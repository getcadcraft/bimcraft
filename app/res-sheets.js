import { activeEnds, endShape, applyDashes } from './dim-ends.js';
import { headItems, gridEnds, gapSegments, PATTERNS } from './anno-heads.js';   // MW.698
import { onPaper, fillLegendLayout, legendAnchor } from './area-schemes.js';   // MW.1024
import { sunFrame } from './sun-shadows-study.js';   // MW.320
import { placedSunTime } from './sun-shadows-state.js';   // MW.1411
import { clockText } from './sun-shadows.js';
import { legendItems, legendHeight, legendLayout, LEGEND_COLUMN_GAP } from './keynotes.js';
import { typeOf, cropBounds } from './viewport-types.js';   // MW.1529
import { turnScene, turnPt, northArrow, normDeg, turnedSize, turnSheetItems, turnMatrix } from './plan-turn.js';   // MW.246
import { scalesOf } from './sheet-drawn.js';   // MW.1507
import { layOutNotes, ownNotesItems, COLUMN_W, MAX_COLUMNS, MAX_PLACED, layOutCalc, calcItems, CALC_W } from './sheet-own-notes.js';   // MW.222: general notes of your own
import { collectSymbols, symbolLegend, collectDrawn, sectionLegend } from './sheet-legend.js';   // MW.222: the symbol legend; MW.1609: lines and hatches
import { LINE_KINDS as LK_, pen } from './line-kinds.js';   // MW.1609: the line table
import { layerMark, cutMark, draftMark } from './legend-hatches.js';   // MW.1609: what a drawn fill or hatch is
import { lw } from './sheet-legend-words.js';   // MW.1609: what a drawn fill or hatch is
import { cloudItems, revisionRows, revisionTable, scaleBar, scaleBarItems, northItems, keyPlan, hull } from './sheet-marks.js';   // MW.318
import { notesItems, notesHeight } from './sheet-notes.js';   // 0.10 BK.157: standard notes from a regulation pack
import { documentItems } from './assembly-schedule-layout.js';
/* SPDX-License-Identifier: Apache-2.0 */
import { layerPrimitives, colorRgb } from './wall-plan-graphics.js';
import { cutFaceItems } from './wall-section-graphics.js';
import { lookFor, lookFill, lookFaces } from './looks.js';   // MW.63: the look a view shows, on its sheet too
import { dimensionFootprint } from './dimension-geometry.js';
import { annoItems } from './plan-annos-items.js';   // 0.12.2 FX.717
import { penHex, penMm, penDash, drawingPalette } from './pen-colors.js';
import { cueColor } from './depth-cue.js';   // MW.685
import { paleItem } from './view-display.js';   // MW.486
import { FADE_GREY } from './anno-only.js';
import { sheetMarkups, toSheet } from './issue-markups.js';   // MW.1659: the issues' markups
import { phaseSceneOf } from './phase-scene.js';
import { layerSceneOf } from './layer-scene.js';   // MW.876: a Hidden view filter leaves elements out of a placed plan
const filterHidden = (sc) => { const g = sc?.lookKey ? globalThis.bimcraftViewFilters?.hiddenGuids?.(sc.lookKey) : null; return g && g.size ? layerSceneOf(sc, g, wallPlanEdges) : sc; };
import { wallPlanEdges } from './wall-plan-graphics.js';   // 0.14 MW.548: a plan on a sheet keeps its own phase view
import { PHASE_PLAN } from './phase-pens.js';   // 0.8 EG.59: the pens of the phases
import { parseTitleSvg, svgTitleItems } from './title-svg.js';   // 0.9 D8.17: a design of the person's own
import { titleBlockItems } from './title-block.js';   // 0.9 SU.1123: title blocks from the library   // 0.9 D8.12-B: sheets print the view pens as shown
/**
 * res-sheets.js — a print-ready drawing set made from the model (0.5 part 4, RC.5): plans of each level, the four exterior
 * elevations, building sections from section lines, schedules, framing elevations of each framed wall — laid out on
 * sheets with title blocks and scales, made again from the model whenever it is asked for (so it always matches). No DOM:
 * bin/test-bimcraft.mjs --res builds a set and checks its PDF.
 *
 *   buildSet(input, { paper, units, project, date }) → sheets: [{ number, title, items }]
 *     input = { plans: [{ title, scene }], elevations: [{ title, view }], sections: [{ title, view }],
 *               schedules: [{ title, head, rows, total }], framing: [{ title, pieces, length, height }],
 *               rcps: [{ ref, title, scene }] (0.6 DC.117: ceiling plans; composeSheet only),
 *               framingPlans: [{ ref, title, scene }] (#1993: a level's beams, members and columns from above; S-1xx sheets after the plans),
 *               callouts: [{ ref (its id), title, scene }] (0.6 DC.117 (c): callouts; composeSheet only) }
 *     scene.drafting [{ lines, closed, rings, solid, segs }] (0.6 DC.117 (d), drafting.js draftingItem): drawn on every plan sheet
 *     (scene: model-ui.js plan scene; view: res-views.js projectView, + grids [{ tag, x }] from model-grids.js gridsInView
 *     (0.6 DF.16: drawn as lines with a bubble on top); pieces: res-framing.js frameWall pieces)
 *   setPdf(sheets, { paper, title, attach }) → Uint8Array   one vector page per sheet (Helvetica, WinAnsi); attach =
 *                                                    { name, bytes, mime, desc }: a file attached to the PDF (EmbeddedFiles)
 *   planSheet(number, title, scene, { paper, units, project, date, extra }) → a sheet with `place` { P (plan mm → sheet mm),
 *                                                    ratio, label }: the plan at the largest standard scale that fits (RC.8)
 *   composeSheet(spec, input, opts) → a sheet you arranged (0.6 DF.19: views at their places and scales; see below)
 *     MW.222: spec.ownNotes (placed note sets, their texts in input.noteSets), spec.symbolLegend and spec.legendFit (the keynote
 *     legend wraps) add `blocks` [{ key 'symbols' | 'notes:<i>', box }], `overflow` [{ i, name, n }] and `unfilled` [field]
 *   sheetSvg(sheet, { paper }) → svg text               the same drawing for the preview
 *   PAPERS · scaleFor(w, h, room, units, minRatio)
 *   readSectionLines(w) · placeSectionLine({ level, a, b, look, name }) → op · changeSectionLine(guid, ch) → op ·
 *   removeSectionLines([guid]) → op
 *
 * A section line is an IfcAnnotation (no geometry; ObjectType "Section line") in its level with CadCraft_SectionLine
 * (AX, AY, BX, BY in the level's plan, Look left | right of A→B, Name "A", Depth — how far behind it to look, 0 = all).
 *
 * An elevation marker (0.10 BT.10: the ribbon's Elevation) is the same record with Kind "elevation" (ObjectType "Elevation marker",
 * Name "1", "2", …): it stands at a point and looks one way, and its view is what is in front of it. It is kept as a short line
 * across that point (so every reader of section lines — sheets, copies, view settings, the elevation editor, key `section:<guid>` —
 * has it at once); only its name, its plan symbol and where the Project Browser lists it differ.
 *   placeElevationMarker({ level, at, toward, name }) → op · elevationMarkerOf(line) → { at, dir } · sectionTitle(line) → words
 */
import { ModelWriter, round } from './model-write.js';
import { ids, val } from './ifc-util.js';
import { t as tr } from './i18n.js';
import { isMetric } from './model-units.js';
import { handStrokes, handSegStrokes, handArcStrokes, passLook, fade } from './hand-lines.js';   // MW.69
import { logoImageFor, prepareSheetLogos } from './logo-image.js';
import * as PDFI from './picture-pdf.js';   // 0.8 D8.8 round 5: pictures in section / elevation views
import { removeDraftingInViews } from './drafting.js';   // MW.689
import { removeCalloutsOf } from './views-model.js';   // MW.1486
import { tagSpot } from './view-callouts.js';   // MW.1486
import { sheetItems } from './elev-draft.js';
import { noteItems } from './comforts-views.js';   // 0.6 round 2 (bim-comforts_PART_2): dimensions, level marks and tags on views
import { pointsFromText, pointsToText, normalizePoints } from './section-jog.js';   // 0.14 MW.491: jogged section lines
import { wordsIn } from './dim-alt.js';   // 0.13 MU.2: the second unit in brackets
import { advance } from './font.js';   // 0.15 FX.1293: the width of a schedule's text on paper
import { annoPt, annoK } from './anno-scale-bim.js';   // 0.10 BK.10: text, dimensions, tags, room names, grid bubbles and view titles sized from paper heights (the one rule: annoscale.js)
import { placeGridHeads } from './grid-head-jog.js';   // MW.1248

export const SECTION_PSET = 'CadCraft_SectionLine';
export const PAPERS = { letter: [279.4, 215.9], tabloid: [431.8, 279.4], archd: [914.4, 609.6], a3: [420, 297], a1: [841, 594], a4: [297, 210], a2: [594, 420], a0: [1189, 841], archc: [609.6, 457.2], arche: [1219.2, 914.4], ansic: [558.8, 431.8], ansid: [863.6, 558.8], ansie: [1117.6, 863.6] };   // MW.269: ANSI C, D, E (ANSI A and B are letter and tabloid)   // 0.9: A4 (the plan Print's paper); SU.1123 adds the library's formats at run time (sheet-formats.js)
/** 0.9 D8.14: a sheet is landscape (the table above) or portrait: the paper key + ':p' (a3:p = 297 × 420), so every place that reads PAPERS[key] works as it was. */
export const PORTRAIT = ':p';
export const isPortrait = (k) => String(k).endsWith(PORTRAIT);
export const baseKey = (k) => (isPortrait(k) ? String(k).slice(0, -PORTRAIT.length) : String(k));
export const portraitKey = (k) => baseKey(k) + PORTRAIT;
for (const [k, [w, h]] of Object.entries(PAPERS)) PAPERS[k + PORTRAIT] = [h, w];
/** 0.9 D8.15: a scale typed by the person → the ratio (paper : real = 1 : ratio), or null when it is not one.
 *  "1:64", "1:2.5", "2:1" (enlarged: 0.5), "64", "1/4\" = 1'", "3/16 in = 1 ft", "1/8=1'-0\"". */
export function parseScale(text) {
  const s = String(text ?? '').trim().replace(/[\u2033\u201d]/g, '"').replace(/[\u2032\u2019]/g, "'").replace(/\s+/g, ' ');
  if (!s) return null;
  const frac = (x) => { const m = /^(\d+(?:\.\d+)?)(?:\s*\/\s*(\d+(?:\.\d+)?))?$/.exec(x.trim()); return m ? (m[2] ? Number(m[1]) / Number(m[2]) : Number(m[1])) : NaN; };
  let r = NaN, m;
  if ((m = /^(\d+(?:\.\d+)?)\s*:\s*(\d+(?:\.\d+)?)$/.exec(s))) r = Number(m[2]) / Number(m[1]);
  else if (/^\d+(?:\.\d+)?$/.test(s)) r = Number(s);
  else if ((m = /^(\d+(?:\s*\/\s*\d+)?(?:\.\d+)?)\s*(?:"|in|inch|inches)?\s*=\s*(\d+(?:\.\d+)?)\s*(?:'|ft|feet|foot)?(?:\s*-?\s*0\s*"?)?$/i.exec(s))) r = (Number(m[2]) * 12) / frac(m[1]);
  return Number.isFinite(r) && r >= 0.01 && r <= 100000 ? Math.round(r * 1000) / 1000 : null;
}
// MW.269: an inch project's lists offer the engineer scales after the architect ones; automatic fitting keeps to the building scales
const offeredScales = (units) => (isMetric(units) ? SCALES.mm : [...SCALES.ftin, ...SCALES.eng]);
const scaleLabel = (units, r) => offeredScales(units).find((x) => x[0] === r)?.[1] || '1:' + r;   // i18n-ignore: a scale ratio
export const scalesFor = (units) => offeredScales(units).map(([ratio, label]) => ({ ratio, label }));   // 0.6 DF.19: the sheet editor's list
const SCALES = {
  ftin: [[16, '3/4" = 1\'-0"'], [24, '1/2" = 1\'-0"'], [32, '3/8" = 1\'-0"'], [48, '1/4" = 1\'-0"'], [64, '3/16" = 1\'-0"'], [96, '1/8" = 1\'-0"'], [192, '1/16" = 1\'-0"'], [384, '1/32" = 1\'-0"']],   // i18n-ignore: drawing scales
  mm: [[20, '1:20'], [25, '1:25'], [50, '1:50'], [100, '1:100'], [200, '1:200'], [500, '1:500'], [1000, '1:1000']],   // i18n-ignore: drawing scales
  eng: [10, 20, 30, 40, 50, 60, 100].map((ft) => [ft * 12, '1" = ' + ft + "'"]),   // i18n-ignore: drawing scales (MW.269)
};
/** MW.1649: the larger scales a sheet of a few chosen elements can take. */
const SMALL_SCALES = {
  ftin: [[4, '3" = 1\'-0"'], [8, '1 1/2" = 1\'-0"'], [12, '1" = 1\'-0"']],   // i18n-ignore: drawing scales
  mm: [[5, '1:5'], [10, '1:10'], [20, '1:20']],   // i18n-ignore: drawing scales
};
export function scaleFor(w, h, room, units = 'ftin', minRatio = 0) {
  const list = SCALES[isMetric(units) ? 'mm' : 'ftin'].filter(([r]) => r >= minRatio);
  const s = list.find(([r]) => w / r <= room[0] && h / r <= room[1]);
  if (s) return { ratio: s[0], label: s[1] };
  const r = Math.ceil(Math.max(w / room[0], h / room[1]));
  return { ratio: r, label: '1:' + r };   // i18n-ignore: a scale ratio
}

// ------------------------------------------------------------------------------------------------- drawing → items
// item: { t: 'line', pts: [[x, y]…], w (mm), g (grey 0 black … 1 white), dash } | { t: 'fill', polys, g } | { t: 'text', s, x, y,
//        size (pt), align, bold, rot } | { t: 'clip', rect: [x0, y0, x1, y1] } … { t: 'unclip' } (0.6 DC.117: what lies between
//        is clipped to the rectangle — a view's crop region)   — all in sheet millimetres, y up from the sheet's bottom
const at = (k, ox, oy) => (p) => [ox + p[0] * k, oy + p[1] * k];
/** MW.69: hand-drawn strokes (model coordinates, hand-lines.js) as sheet lines: the second pass narrower and lighter. */
function handItems(out, strokes, P, hand, { w, g = 0, color, dash }) {
  for (const s of strokes) {
    const L = passLook(hand, s.pass);
    out.push({ t: 'line', pts: s.pts.map(P), w: w * L.wMul, g: fade(g, L.alpha), color: color ? fadeHex(color, L.alpha) : undefined, dash });
  }
}
const fadeHex = (c, alpha) => (/^#[0-9a-f]{6}$/i.test(c) ? '#' + [1, 3, 5].map((i) => Math.round(fade(parseInt(c.slice(i, i + 2), 16) / 255, alpha) * 255).toString(16).padStart(2, '0')).join('') : c);
/**
 * 0.15 MW.627: the plan slice of a point cloud as dots on a sheet: one dot for each 0.7 mm of paper (k = sheet mm per plan mm) so a big scan stays a drawing, at most 20 000.
 * scene.cloud = { xy: 2 numbers a point (plan mm), n }.
 */
export function cloudDots(out, cloud, P, k) {
  const cell = 0.7 / (k || 1), seen = new Set(), xy = cloud.xy, MAX = 20000;
  for (let i = 0, n = Math.min(cloud.n, Math.floor(xy.length / 2)); i < n && seen.size < MAX; i++) {
    const x = xy[2 * i], y = xy[2 * i + 1];
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    const key = (Math.floor(x / cell) + 4e6) * 8e6 + (Math.floor(y / cell) + 4e6);
    if (seen.has(key)) continue;
    seen.add(key);
    const q = P([x, y]);
    out.push({ t: 'line', pts: [q, [q[0] + 0.2, q[1]]], w: 0.3, g: 0.4 });
  }
}
function planItems(modelScene, P, k, { noNorth = false } = {}) {   // MW.318: noNorth = a north mark placed on the sheet stands in for the automatic one
  const scene = turnScene(modelScene);   // MW.246: drawn as the view shows it
  const LK = lookFor(modelScene.lookKey), lk = (key) => lookFill(LK, key);   // MW.63: null when this view shows no look
  const out = [], seg = (a, w, g, dash, lk) => { for (let i = 0; i < a.length; i += 4) out.push({ t: 'line', pts: [P([a[i], a[i + 1]]), P([a[i + 2], a[i + 3]])], w, g, dash, ...(lk ? { lk } : {}) }); };
  const segK = (a, kind) => seg(a, LK_[kind].w, LK_[kind].g, LK_[kind].dash, kind);
  const scaleR = k > 0 ? 1 / k : modelScene.scale || 50;   // MW.1609: the view's ratio, for the hatch of a legend swatch
  // MW.69: a view drawn by hand: the same model lines the screen draws by hand, sized in this sheet's millimetres (k)
  // 0.16 MW.1125: the map under this plan (rsu-sheets.js puts scene.overlays there when the level has one): first, clipped to the view, turned as the view is; its credit in the view's corner, once
  const maps = modelScene.overlays || [];
  if (maps.length) {
    const bb = boundsOfScene(modelScene), o = P([0, 0]), ex = P([1, 0]), ey = P([0, 1]), p0 = P([bb.x0, bb.y0]), p1 = P([bb.x1, bb.y1]);
    out.push({ t: 'clip', rect: [Math.min(p0[0], p1[0]), Math.min(p0[1], p1[1]), Math.max(p0[0], p1[0]), Math.max(p0[1], p1[1])] });
    for (const im of maps) {
      const m = turnMatrix(im.m, modelScene.turn || 0), X = (u, v) => [P([u, v])[0] - o[0], P([u, v])[1] - o[1]];
      const a = X(m[0], m[1]), c = X(m[2], m[3]), e = P([m[4], m[5]]);
      out.push({ t: 'image', image: im.image, w: im.w, h: im.h, opacity: im.opacity ?? 1, href: im.href || null, name: im.name || '', m: [a[0], a[1], c[0], c[1], e[0], e[1]] });
    }
    out.push({ t: 'unclip' });
    const credit = [...new Set(maps.map((x) => x.credit).filter(Boolean))].join('; ');
    if (credit) out.push({ t: 'text', s: credit, x: Math.min(p0[0], p1[0]) + 1, y: Math.min(p0[1], p1[1]) + 1.2, size: 5, g: 0.3, align: 'left', mapCredit: true });
  }
  const H = scene.hand ? { ...scene.hand, paper: k } : null;
  const byHand = (strokes, look) => handItems(out, strokes, P, H.hand, look);
  // 0.9 D8.12-B: segments in a view pen { w (screen px), dash, color (token) }
  const segPen = (a, p, w0, lk) => { const w = p.w ? penMm(p.w) : w0, color = p.color ? penHex(p.color) : undefined, dash = penDash(p.dash) || undefined; for (let i = 0; i < a.length; i += 4) out.push({ t: 'line', pts: [P([a[i], a[i + 1]]), P([a[i + 2], a[i + 3]])], w, g: 0, color, dash, ...(lk ? { lk } : {}) }); };
  if (LK && LK.kind === 'scale') for (const r of scene.rooms || []) { const c = r.poly?.length ? LK.colorOf.get(r.key) : null; if (c) out.push({ t: 'fill', polys: [r.poly.map(P)], color: c, look: true }); }   // MW.350: a number scale fills the rooms, under the walls
  for (const f of scene.fills || []) out.push({ t: 'fill', polys: [f.poly, ...(f.holes || [])].map((r) => r.map(P)), color: onPaper(f.color), look: true });   // MW.1024: color fill, under the drawing
  if (scene.underlay?.segs?.length) segK(scene.underlay.segs, 'under');   // 0.6 DC.117: another level, light, under everything
  if (scene.cloud?.n) cloudDots(out, scene.cloud, P, k);   // 0.15 MW.627: a point cloud's slice at the cut, as dots (already cut by the crop box)
  if (scene.sunShadow?.pieces?.length) out.push({ t: 'fill', polys: scene.sunShadow.pieces.map((p) => p.map(P)), g: 1 - scene.sunShadow.tone / 100 });   // MW.320: the sun's shadow, under the drawing
  for (const b of scene.below || []) {
    if (!b.ll) { segK(b.segs, 'below'); continue; }
    const n0 = out.length; seg(b.segs, b.ll.mm || LK_.below.w, b.ll.pale ? 0.75 : LK_.below.g, undefined, 'link');   // MW.322: a linked model's look
    if (!b.ll.pale && /^#[0-9a-f]{6}$/i.test(b.ll.color || '')) for (let i = n0; i < out.length; i++) out[i].color = b.ll.color;
  }
  for (const b of scene.above || []) segK(b.segs, 'above');   // 0.6 DF.19: above the cut, under the range's top
  for (const c of scene.cut || []) {
    if (c.loops?.length) out.push({ t: 'fill', polys: c.loops.map((l) => { const pts = []; for (let i = 0; i + 1 < l.length; i += 2) pts.push(P([l[i], l[i + 1]])); return pts; }), g: 0.75, ...(lk(c.key) ? { color: lk(c.key), look: true } : { lh: cutMark(c, 0.75) }) });
    if (H) byHand(handSegStrokes(c.segs, H), { w: c.pen?.w ? penMm(c.pen.w) : LK_.cut.w, color: c.pen?.color ? penHex(c.pen.color) : undefined, dash: penDash(c.pen?.dash) || undefined });
    else if (c.pen) segPen(c.segs, c.pen, LK_.cut.w, 'cut'); else segK(c.segs, 'cut');   // 0.9 D8.12-B: printed as shown
  }
  for (const w of scene.walls || []) {
    if (w.pale) { for (const p of w.pieces || [w.poly]) if (p?.length) out.push({ t: 'line', pts: [...p.map(P), P(p[0])], ...pen('pale') }); continue; }   // 0.14 MW.548: another phase, pale: the thin grey outline
    const wl = lk(w.key);   // MW.63: a look on: one colour for the wall; the layers' fills give way, their lines stay
    if (w.layers) for (const it of layerPrimitives(w, (l) => (wl ? null : layerMark(l, scaleR, w.sketch)))) { if (wl && it.t === 'fill') continue; out.push(it.t === 'fill' ? { ...it, polys: it.polys.map(p => p.map(P)) } : { ...it, pts: it.pts.map(P) }); }
    if (!w.layers || wl) for (const p of w.pieces || [w.poly]) if (p?.length) out.push({ t: 'fill', polys: [p.map(P)], g: 0.55, ...(wl ? { color: wl, look: true } : w.layers ? {} : { lh: { g: 0, key: 'cut:wall', nameKey: 'fill.wall', gray: 0.55 } }) });
    if (w.joinFill) { const c = wl || w.layers?.find((l) => l.fill !== 'none' && l.polys.length)?.color; for (const p of w.joinFill) out.push({ t: 'fill', polys: [p.map(P)], ...(c ? { color: c } : { g: 0.55 }) }); }   // MW.1531
  }
  if (H) { if (!scene.wallEdges) for (const w of scene.walls || []) for (const p of w.pieces || [w.poly]) if (p?.length) byHand(handStrokes(p, true, H), { w: LK_['cut-wall'].w }); }
  // MW.1609: where a pen covers every wall's outline with a line as heavy or heavier, the plain outline under it is not a line of the legend
  const covered = (scene.walls || []).length && (scene.walls || []).every((w) => w.pale || (w.pen && penMm(w.pen.w || 1.75) >= LK_['cut-wall'].w));
  for (const p of scene.wallEdges || []) if (H) byHand(handStrokes(p, true, H), { w: LK_['cut-wall'].w }); else out.push({ t: 'line', pts: [...p.map(P), P(p[0])], w: LK_['cut-wall'].w, g: 0, ...(covered ? {} : { lk: 'cut-wall' }) });
  // 0.8 EG.59 on a sheet (0.14 MW.548): the wall's outline in its phase's pen: existing light grey, to demolish red dashed, new heavy
  for (const w of scene.walls || []) {
    const ph = !w.pale && w.phase && PHASE_PLAN[w.phase];
    if (!ph) continue;
    const color = '#' + ph.rgb.map((c) => Math.round(c * 255).toString(16).padStart(2, '0')).join('');
    for (const p of w.pieces || [w.poly]) if (p?.length) out.push({ t: 'line', pts: [...p.map(P), P(p[0])], w: ph.mm, g: 0, color, ...(ph.mmDash ? { dash: ph.mmDash } : {}), lk: w.phase === 'demolish' || w.phase === 'new' ? w.phase : 'existing' });
  }
  // 0.9 D8.12-B: a view's pen override on a wall, printed as the screen shows it: the outline again in that weight, line and colour
  for (const w of scene.walls || []) if (w.pen) for (const p of w.pieces || [w.poly]) if (p?.length) if (H) byHand(handStrokes(p, true, H), { w: penMm(w.pen.w || 1.75), color: w.pen.color ? penHex(w.pen.color) : undefined, dash: penDash(w.pen.dash) || undefined }); else out.push({ t: 'line', pts: [...p.map(P), P(p[0])], w: penMm(w.pen.w || 1.75), g: 0, color: w.pen.color ? penHex(w.pen.color) : undefined, dash: penDash(w.pen.dash) || undefined, lk: 'cut-wall' });
  for (const s of scene.symbols || []) {
    if (s.pale) { for (const l of s.lines || []) segK(l, 'pale'); for (const l of s.thin || []) segK(l, 'pale'); continue; }   // 0.14 MW.548: another phase, pale
    if (s.demo) { for (const l of s.lines || []) segPen(l, { dash: 'dash' }, LK_.demolish.w, 'demolish'); for (const l of s.thin || []) segPen(l, { dash: 'dash' }, 0.13, 'demolish'); continue; }   // 0.14 MW.548: comes out, dashed
    if (H) byHand(handSegStrokes((s.lines || []).flat(), H), { w: s.lw ? penMm(s.lw) : LK_.symbol.w, color: s.color ? penHex(s.color) : undefined });
    else if (s.lw || s.color) { for (const l of s.lines || []) segPen(l, { w: s.lw, color: s.color }, LK_.symbol.w, 'symbol'); } else   // 0.9 D8.12-B: a door / window pen
    for (const l of s.lines || []) segK(l, 'symbol');
    for (const a of s.arcs || []) { if (H) { byHand(handArcStrokes(a, H), { w: LK_.thin.w }); continue; } const steps = Math.max(8, Math.ceil(Math.abs(a.a1 - a.a0) / (Math.PI / 32))); const pts = []; for (let i = 0; i <= steps; i++) { const t = a.a0 + (a.a1 - a.a0) * i / steps; pts.push(P([a.c[0] + a.r * Math.cos(t), a.c[1] + a.r * Math.sin(t)])); } out.push({ t: 'line', pts, ...pen('thin') }); }
    for (const l of s.thin || []) segK(l, 'thin');
    for (const l of s.dashed || []) segK(l, 'hidden');
    if (s.printText) for (const tx of s.texts || []) { const q = P(tx.p); out.push({ t: 'text', s: String(tx.text ?? ''), x: q[0], y: q[1] - tx.h * k * 0.35, size: tx.h * k * 72 / 25.4, rot: (tx.rot || 0) * Math.PI / 180 }); }   // MW.564: a room or area tag's words
  }
  // 0.6 DC.117 (d): drafting lines and hatch regions drawn in this view
  for (const d of scene.drafting || []) {
    const col = d.pen?.color ? penHex(d.pen.color) : undefined;   // 0.9 D8.12-B: a drafting pen
    const dm = draftMark(d, col); if (d.solid && d.rings) out.push({ t: 'fill', polys: d.rings.map((r) => r.map(P)), g: 0.6, color: col, ...(dm ? { lh: dm } : {}) });
    if (d.mask) out.push({ t: 'fill', polys: d.rings.map((r) => r.map(P)), g: 1 });   // MW.236: a masking region: the paper colour over what is under it
    if (d.segs?.length) { const n0 = out.length; if (col) segPen(d.segs, { color: d.pen.color }, 0.13); else seg(d.segs, 0.13, 0); if (dm && out.length > n0) out[n0].lh = dm; }
    const dk = d.kind === 'hatch' ? 'region' : 'draft';
    if (!d.noEdge) for (const l of d.lines || []) if (l.length > 1) if (H) byHand(handStrokes(l, !!d.closed, H), { w: d.pen?.w ? penMm(d.pen.w) : LK_[dk].w, color: col, dash: penDash(d.pen?.dash) || undefined }); else out.push({ t: 'line', pts: [...l.map(P), ...(d.closed ? [P(l[0])] : [])], w: d.pen?.w ? penMm(d.pen.w) : LK_[dk].w, g: 0, color: col, dash: penDash(d.pen?.dash) || undefined, ...(d.insul ? { lh: dm } : d.mask ? {} : { lk: dk }) });
  }
  // BK.104: labels along lines (scene.labels [{ p, rot (degrees), text }]: building lines and servitudes)
  for (const lb of scene.labels || []) { const q = P(lb.p); out.push({ t: 'text', s: String(lb.text || ''), x: q[0], y: q[1], size: annoPt('text'), rot: (lb.rot || 0) * Math.PI / 180 }); }
  for (const d of scene.dims || []) {
    const L = Math.hypot(d.b[0] - d.a[0], d.b[1] - d.a[1]);
    if (L < 1) continue;
    const u = [(d.b[0] - d.a[0]) / L, (d.b[1] - d.a[1]) / L], n = [-u[1], u[0]], off = d.offPx !== undefined ? d.offPx * 0.3 / k : d.off || 0;   // screen px → about 0.3 mm of paper
    const A = [d.a[0] + n[0] * off, d.a[1] + n[1] * off], B = [d.b[0] + n[0] * off, d.b[1] + n[1] * off];
    out.push({ t: 'line', pts: [P(A), P(B)], w: LK_.dim.w, g: 0, color: d.pen?.color ? penHex(d.pen.color) : undefined, lk: 'dim' });
    if (d.witnesses) for (const [i, q] of [A, B].entries()) out.push({ t: 'line', pts: [P(d.witnesses[i]), P(q)], w: 0.13, g: 0 });
    const ends = activeEnds();   // MW.1687
    for (const [i, q] of [A, B].entries()) {
      const sh = endShape(ends.kind, ends.size, q, u, n, i ? -1 : 1, 1 / k);
      for (const l of sh.lines) out.push({ t: 'line', pts: l.map(P), w: 0.13, g: 0 });
      if (sh.fills.length) out.push({ t: 'fill', polys: sh.fills.map((poly) => poly.map(P)), g: 0 });
    }
    let rot = Math.atan2(u[1], u[0]);
    if (rot > Math.PI / 2 + 1e-9 || rot <= -Math.PI / 2) rot += Math.PI;
    const mid = P([(A[0] + B[0]) / 2, (A[1] + B[1]) / 2]);
    const dg = 0.8 * annoK('dimension');   // 0.10 BK.10: the text's gap above the line grows with its paper height
    const words = d.auto ? wordsIn(d, (s) => textMm(s, annoPt('dimension')) * 1.1, L * k) : d.text;   // MU.2: the view's own figures write the first unit alone where both do not fit; a placed dimension always writes both here
    out.push({ t: 'text', s: words, x: mid[0] - Math.sin(rot) * dg, y: mid[1] + Math.cos(rot) * dg, size: annoPt('dimension'), rot });
  }
  for (const a of scene.annos || []) if (!a.noprint) out.push(...annoItems(a.prims, P, k));   // MW.1639: private notes are not printed   // 0.12.2 FX.717: angular dimensions, spot levels, text and leaders
  for (const r of scene.rooms || []) {
    if (!r.at || !r.label) continue;
    const q = P(r.at);
    r.label.forEach((s, i) => out.push({ t: 'text', s, x: q[0], y: q[1] - (i - (r.label.length - 1) / 2) * 3.4 * annoK('room'), size: i ? annoPt('tag') : annoPt('room'), bold: !i }));   // 0.10 BK.10
  }
  // grid lines (0.6 DF.16): thin dash-dot, a 7 mm bubble beyond each end the grid shows them at
  const gridAt = placeGridHeads(scene.grids, 1 / k, { radius: 3.5 * annoK('grid'), crop: scene.crop || null });   // MW.1248: at the placed view's scale
  for (const [i, x] of (scene.grids || []).entries()) {
    const a = P(x.a), b = P(x.b), L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], moved = gridAt[i];
    const angled = [[moved.a, moved.start], [moved.b, moved.end]].filter((s) => s[1]).flatMap(([p, q]) => gridLines(P(p), P(q), x.style && { ...x.style, gap: 0 }));
    out.unshift(...gridLines(P(moved.a), P(moved.b), x.style), ...angled);
    const br = 3.5 * annoK('grid'), ends = gridEnds(x);   // 0.10 BK.10: the bubble grows with its letter; MW.698: or the grid type's heads
    for (const [head, at, s] of [[ends.start, moved.start ? P(moved.start) : a, -1], [ends.end, moved.end ? P(moved.end) : b, 1]]) {
      const d = [u[0] * s, u[1] * s];
      if (head === 'builtin') out.push(...bubble([at[0] + d[0] * br, at[1] + d[1] * br], x.tag, br));
      else if (head) out.push(...headItems(head, at, d, { Label: x.tag }, { color: x.style?.color }));
    }
  }
  for (const h of scene.heads || []) out.push(...headItems(h.head, P(h.at), h.dir, h.fields, { centered: h.centered }));   // MW.698: section heads
  // MW.246: a view with a turn set shows where true north is, just above its top right corner, clear of the drawing and its crop
  const mark = [], nb = scene.north && !noNorth ? boundsOfScene(scene) : null;
  if (nb) {
    const A = northArrow(scene.north), R = 2.5, c = P([nb.x1, nb.y1]), cx = c[0] - 5, cy = c[1] + 5, at = ([x, y]) => [cx + x * R, cy + y * R];
    mark.push({ t: 'line', pts: A.shaft.map(at), w: 0.35, g: 0 }, { t: 'fill', polys: [A.head.map(at)], g: 0 },
      { t: 'text', s: 'N', x: at(A.letter)[0], y: at(A.letter)[1] - 1, size: 7, bold: true });   // i18n-ignore: the north mark of a drawing
    for (const it of mark) it.northMark = true;   // MW.1529: a cropped placement keeps the mark at its corner
  }
  // 0.6 DC.117: a crop region clips the whole view
  applyDashes(out);   // MW.1687: the project's line types
  if (scene.crop) { const a = P([scene.crop[0], scene.crop[1]]), b = P([scene.crop[2], scene.crop[3]]); return [{ t: 'clip', rect: [a[0], a[1], b[0], b[1]] }, ...out, { t: 'unclip' }, ...mark]; }
  // MW.1024: the legend of the color fill, on white, beside the drawing
  if (scene.fillLegend?.rows?.length) {
    const lg = fillLegendLayout(scene.fillLegend), [x0, y1] = P(legendAnchor(scene, scene.crop ? 1 / k : scene.scale || 100));
    const rect = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
    out.push({ t: 'fill', polys: [rect(x0, y1 - lg.h, lg.w, lg.h)], g: 1 }, { t: 'line', pts: [...rect(x0, y1 - lg.h, lg.w, lg.h), [x0, y1 - lg.h]], w: 0.2, g: 0.6 });
    for (const it of lg.items) out.push(it.t === 'box' ? { t: 'fill', polys: [rect(x0 + it.x, y1 - it.y - it.h, it.w, it.h)], color: it.color, look: true }
      : { t: 'text', s: it.s, x: x0 + it.x, y: y1 - it.y, size: it.bold ? 8 : 7, align: it.right ? 'right' : 'left', bold: !!it.bold });
  }
  return [...out, ...mark];
}
/** A grid line (sheet mm): thin dash-dot, or its grid type's pattern, color and middle gap (MW.698). */
function gridLines(a, b, style) {
  const dash = style ? PATTERNS[style.pattern] : PATTERNS.dashdot, color = style?.color;
  return gapSegments(a, b, style?.gap).map((pts) => ({ t: 'line', pts, w: LK_.grid.w, g: color ? 0 : LK_.grid.g, ...(dash ? { dash } : {}), ...(color ? { color } : {}), lk: 'grid', ...(style ? { ownDash: true } : {}) }));   // MW.1687: a grid type keeps its pattern
}
/** A grid bubble (sheet mm): a white circle, its outline, the label. */
function bubble(c, tag, r = 3.5 * annoK('grid')) {
  const pts = [];
  for (let i = 0; i <= 24; i++) { const a = i / 24 * Math.PI * 2; pts.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]); }
  return [{ t: 'fill', polys: [pts], g: 1 }, { t: 'line', pts, w: 0.25, g: 0 }, { t: 'text', s: tag, x: c[0], y: c[1] - 1.1 * annoK('grid'), size: annoPt('grid') * (tag.length > 2 ? 5 / 6.5 : 1), bold: true }];
}
const LAYER_REASONS = ['unsupported-cut', 'unavailable-layers', 'end-cut'];   // wall-section-graphics.js: layered cut faces that fell back to the envelope
/** MW.1486: callouts drawn on a section or elevation: the frame, a leader and the tag, at the size plans use (5 mm on paper). */
export function calloutItems(callouts, P, k) {
  const out = [];
  for (const c of callouts) {
    const [x0, y0, x1, y1] = c.crop, { at, lead } = tagSpot(c.crop, 5 / k), q = P(at);
    const ring = Array.from({ length: 49 }, (_, i) => [q[0] + 5 * Math.cos((i % 48) * Math.PI / 24), q[1] + 5 * Math.sin((i % 48) * Math.PI / 24)]);
    out.push({ t: 'line', pts: [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]].map(P), w: 0.25, g: 0 }, { t: 'line', pts: lead.map(P), w: 0.18, g: 0 }, { t: 'line', pts: ring, w: 0.25, g: 0 });
    c.label.forEach((s, i) => out.push({ t: 'text', s, x: q[0], y: q[1] - (i - (c.label.length - 1) / 2) * 3.4 * annoK('room'), size: i ? annoPt('tag') : annoPt('room'), bold: !i }));
  }
  return out;
}
const DEMO_INK = '#' + PHASE_PLAN.demolish.rgb.map((c) => Math.round(c * 255).toString(16).padStart(2, '0')).join('');
export function viewItems(view, P, k = 0) {
  const out = [];
  const scaleR = k > 0 ? 1 / k : view.scale || 50;   // MW.1609: the view's ratio, for the hatch of a legend swatch
  // 0.8 D8.8 round 5: pictures standing on a plane square to this view (res-ui.js attaches them as view.images), under all the lines
  if (view.images?.length) {
    const o = P([0, 0]), ex = P([1, 0]), kk = ex[0] - o[0], b = view.bounds;
    if (b) { const p0 = P([b.x0, b.y0]), p1 = P([b.x1, b.y1]); out.push({ t: 'clip', rect: [Math.min(p0[0], p1[0]), Math.min(p0[1], p1[1]), Math.max(p0[0], p1[0]), Math.max(p0[1], p1[1])] }); }
    for (const im of view.images) {
      const m = im.m;
      out.push({ t: 'image', image: im.image, w: im.w, h: im.h, opacity: im.opacity ?? 1, href: im.href || null, name: im.name || '', m: [m[0] * kk, m[1] * kk, m[2] * kk, m[3] * kk, o[0] + m[4] * kk, o[1] + m[5] * kk] });
    }
    if (b) out.push({ t: 'unclip' });
  }
  // MW.69: a section or elevation drawn by hand (view.hand, rsu-sheets.js): lines beyond (openings among them), cut outlines and the
  // ground line; fills, layer lines and hatches, grids and notes stay ruled
  const H = view.hand ? { ...view.hand, paper: k > 0 ? k : 1 / (view.scale > 0 ? view.scale : 50) } : null;
  // MW.63: a look on: the faces seen, far to near, under the lines (clipped to the view)
  const LV = lookFor(view.lookKey), faces = lookFaces(view, LV);
  if (faces.length) {
    const b0 = view.bounds, p0 = b0 ? P([b0.x0, b0.y0]) : null, p1 = b0 ? P([b0.x1, b0.y1]) : null;
    if (b0) out.push({ t: 'clip', rect: [Math.min(p0[0], p1[0]), Math.min(p0[1], p1[1]), Math.max(p0[0], p1[0]), Math.max(p0[1], p1[1])] });
    for (const f of faces) out.push({ t: 'fill', polys: f.polys.map((poly) => poly.map(P)), g: 1, color: f.color, look: true });
    if (b0) out.push({ t: 'unclip' });
  }
  if (view.sunShadow?.loops?.length) out.push({ t: 'fill', polys: view.sunShadow.loops.map((p) => p.map(P)), g: 1 - view.sunShadow.tone / 100 });   // MW.760: the sun's shadow on the faces seen, under the lines
  // MW.706: a material's surface pattern on the faces this view sees (surface-pattern.js), under the lines
  for (const sp of view.surfaces || []) {
    const n0 = out.length;
    for (let i = 0; i + 3 < sp.segs.length; i += 4) out.push({ t: 'line', pts: [P([sp.segs[i], sp.segs[i + 1]]), P([sp.segs[i + 2], sp.segs[i + 3]])], w: 0.1, g: 0, color: sp.color });
    if (out.length > n0 && sp.fam?.length) out[n0].lh = { g: 1, key: 'surf:' + [sp.name, sp.pattern, sp.color].join('|'), name: sp.name, nameKey: 'fill.surface', ink: sp.color, w: 0.1, pat: { lines: sp.fam, s: 1 }, k: 1 / scaleR };
  }
  for (const l of view.lines || []) {
    // MW.685: a cued line (l[5] = shade) is drawn paler; with the model's own ink or paper colour (MW.345) it is mixed from them
    const sh = l[5] ?? 1, g = l[6] ? 1 - 0.22 * sh : 1 - sh, color = l[6] ? cueColor(sh, FADE_GREY, drawingPalette.paper || '#ffffff') : sh < 1 && (drawingPalette.ink || drawingPalette.paper) ? cueColor(sh, drawingPalette.ink || '#000000', drawingPalette.paper || '#ffffff') : undefined;   // MW.486: l[6] = halftone in this view
    if (H) handItems(out, handSegStrokes(l.slice(0, 4), H), P, H.hand, { w: LK_.beyond.w, g, color }); else out.push({ t: 'line', pts: [P([l[0], l[1]]), P([l[2], l[3]])], w: LK_.beyond.w, g, ...(color ? { color } : {}), lk: 'beyond' });
  }
  // MW.622: linked models as their look says (link-look.js linkViewGroups): lines, then cut outlines (a link's cut is not filled)
  for (const g of view.linkLines || []) for (const l of g.lines) out.push({ t: 'line', pts: [P([l[0], l[1]]), P([l[2], l[3]])], w: g.mm || (g.pale ? 0.13 : LK_.link.w), g: g.pale ? 0.7 : 0, ...(g.color && !g.pale ? { color: g.color } : {}), lk: 'link' });
  for (const g of view.linkCuts || []) for (const lp of g.loops) { const q = Array.isArray(lp[0]) ? lp : Array.from({ length: lp.length >> 1 }, (_, i) => [lp[2 * i], lp[2 * i + 1]]); if (q.length > 2) out.push({ t: 'line', pts: [...q.map(P), P(q[0])], w: g.mm || (g.pale ? 0.13 : 0.35), g: g.pale ? 0.7 : 0, ...(g.color && !g.pale ? { color: g.color } : {}), lk: 'link' }); }
  // MW.623: Structure, fade others: what carries no load is a thin grey outline, no fill (load-bearing.js applyStructureView)
  for (const l of view.fadedLines || []) out.push({ t: 'line', pts: [P([l[0], l[1]]), P([l[2], l[3]])], ...pen('pale') });
  for (const c of view.fadedCuts || []) for (const lp of c.loops || []) { const q = Array.isArray(lp[0]) ? lp : Array.from({ length: lp.length >> 1 }, (_, i) => [lp[2 * i], lp[2 * i + 1]]); if (q.length > 2) out.push({ t: 'line', pts: [...q.map(P), P(q[0])], ...pen('pale') }); }
  for (const c of view.cuts || []) {
    const items = cutFaceItems(c,P,k>0?1/k:c.scale, c.ht || c.seeAlpha != null ? null : lookFill(LV, c.key), true).map((it) => paleItem(it, c.ht, c.seeAlpha));   // its last items are the outlines, one a loop; MW.486
    if (H) items.length -= c.loops.length;
    for (const it of items) out.push(it);
    if (H) for (const l of c.loops) handItems(out, handStrokes(l, true, H), P, H.hand, paleItem({ t: 'line', w: LK_['cut-section'].w, g: 0 }, c.ht, c.seeAlpha));
  }   // #1995: a loop, not push(...a): a view of a big model has more items than a call takes arguments ("Maximum call stack size exceeded")
  // 0.14 MW.548: what comes out, in a section or elevation: dashed in the demolition pen
  for (const l of view.demoLines || []) out.push({ t: 'line', pts: [P([l[0], l[1]]), P([l[2], l[3]])], w: LK_.demolish.w, g: 0, color: DEMO_INK, dash: PHASE_PLAN.demolish.mmDash, lk: 'demolish' });
  for (const c of view.demoCuts || []) for (const lp of c.loops || []) { const q = Array.isArray(lp[0]) ? lp : Array.from({ length: lp.length >> 1 }, (_, i) => [lp[2 * i], lp[2 * i + 1]]); if (q.length > 2) out.push({ t: 'line', pts: [...q.map(P), P(q[0])], w: PHASE_PLAN.demolish.mm, g: 0, color: DEMO_INK, dash: PHASE_PLAN.demolish.mmDash, lk: 'demolish' }); }
  // grid lines seen end on (0.6 DF.16): from under the ground line to above the top, the bubble on top
  const b = view.bounds;
  if (b) for (const g of view.grids || []) {
    if (g.x < b.x0 - 1 || g.x > b.x1 + 1) continue;
    const lo = P([g.x, Math.max(b.y0 - 300, g.y0 ?? -Infinity)]), hi = P([g.x, Math.min(b.y1 + 600, g.y1 ?? Infinity)]);   // MW.701: g.y0 / y1 = the scope box's levels
    const top = g.style ? (g.style.end !== 'none' ? g.style.end : g.style.start) : 'builtin';   // MW.698: the type's head stands on top
    out.push(...gridLines(lo, hi, g.style), ...(top === 'builtin' ? bubble([hi[0], hi[1] + 3.5 * annoK('grid')], g.tag) : top === 'none' ? [] : headItems(top, hi, [0, 1], { Label: g.tag }, { color: g.style.color })));
  }
  // the ground line under it all, past both ends — unless the model has its ground (terrain draws itself)
  const groundY=view.groundY??b?.y0;
  if (b && !view.ground && groundY>=b.y0 && groundY<=b.y1) { if (H) handItems(out, handSegStrokes([b.x0 - 450, groundY, b.x1 + 450, groundY], H), P, H.hand, { w: LK_.ground.w }); else out.push({ t: 'line', pts: [P([b.x0 - 450, groundY]), P([b.x1 + 450, groundY])], ...pen('ground') }); }
  // 0.6 round 2 (bim-comforts_PART_2): the view's notes — level marks, dimensions, door / window / item tags (comforts-views.js)
  for (const it of sheetItems(view.drafting, P)) out.push(it);   // MW.689: drafting lines, hatch and masks drawn in this view
  if (view.notes?.length && k > 0) for (const it of noteItems(view.notes, P, k)) out.push(it);
  if (view.callouts?.length && k > 0) for (const it of calloutItems(view.callouts, P, k)) out.push(it);   // MW.1486
  // 0.10 BK.4 (the small-house run): at coarse detail the cut is the plain envelope by design, so a wall whose LAYERS could not be
  // drawn (joined walls, a cut at a wall's end) is not a fault of the drawing: the line is printed only when layers were asked for.
  const said = (view.warnings || []).filter((w) => (view.detail && view.detail !== 'coarse') || !LAYER_REASONS.includes(w.reason));
  if(b && said.length)out.push({t:'text',s:tr('proj.diagnostic')+' '+[...new Set(said.map(w=>w.reason))].join(', '),x:P([b.x0,b.y1])[0],y:P([b.x0,b.y1])[1]+4,size:annoPt('text'),align:'left'});
  return applyDashes(out);
}
/** MW.350: the legend of a number scale on a sheet: a line with the ends and unit, then a swatch and the count per band, under (y) the view. [] when the view shows no scale. */
function scaleLegendItems(lg, x, y, width) {
  if (!lg || lg.kind !== 'scale' || !lg.legend?.length) return [];
  const num = (v) => String(Math.round(v * 100) / 100), out = [], rows = lg.legend.filter((l) => l.count || !l.none);
  const head = tr('color.scale.head', { what: lg.what || '', min: num(lg.min), max: num(lg.max), unit: lg.unit });
  out.push({ t: 'text', s: head, x, y: y - 3, size: annoPt('text'), align: 'left' });
  const sw = Math.min(14, width / Math.max(1, rows.length) - 1);
  rows.forEach((l, i) => {
    const x1 = x + i * (sw + 1), y1 = y - 14;
    out.push({ t: 'fill', polys: [[[x1, y1], [x1 + sw, y1], [x1 + sw, y1 + 6], [x1, y1 + 6]]], color: l.color, look: true });
    out.push({ t: 'text', s: l.none ? tr('color.scale.none') + ' ' + l.count : String(l.count), x: x1, y: y1 - 3, size: annoPt('text') * 0.8, align: 'left' });
  });
  return out;
}
function framingItems(fr, P) {
  const out = [];
  for (const pc of fr.pieces) {
    if (!pc.box) continue;
    const b = pc.box, r = [P([b.x0, b.z0]), P([b.x1, b.z0]), P([b.x1, b.z1]), P([b.x0, b.z1])];
    if (/header|sill|plate/.test(pc.role)) out.push({ t: 'fill', polys: [r], g: /header/.test(pc.role) ? 0.8 : 0.9 });
    out.push({ t: 'line', pts: [...r, r[0]], w: 0.13, g: 0 });
  }
  return out;
}
/** 0.10 BK.10: a schedule row's height on paper (5 mm for the app's own text size; it grows with the office's). */
const ROW_H = () => 5 * annoK('schedule');
/** 0.15 FX.1293: text width on paper in mm, at `pt`, in the sheet's Helvetica (bold a little wider). */
const MM_PT = 25.4 / 72, CELL_PAD = 4;   // 1.5 mm in front of the text (as drawn), 2.5 behind it
const textMm = (s, pt, bold) => advance(String(s ?? '')) / 1000 * pt * MM_PT * (bold ? 1.08 : 1);
/** The pieces of a cell's text: words, a word wider than the column cut into pieces (never lost, never over the next column). */
function wrapCell(s, maxMm, pt, bold) {
  const out = []; let line = '';
  const fits = (t) => textMm(t, pt, bold) <= maxMm + 1e-6;
  for (let word of String(s ?? '').split(/\s+/).filter(Boolean)) {
    while (!fits(word) && word.length > 1) {   // one long word: as many characters as the column takes
      let n = word.length - 1; while (n > 1 && !fits(word.slice(0, n))) n--;
      if (line) { out.push(line); line = ''; }
      out.push(word.slice(0, n)); word = word.slice(n);
    }
    const t = line ? line + ' ' + word : word;
    if (!line || fits(t)) line = t; else { out.push(line); line = word; }
  }
  if (line || !out.length) out.push(line);
  return out;
}
/** A table's columns: the width each column wants for its text on one line (`nat`), and the least it can have (`min`: its longest word). */
function tableColumns(sc) {
  const pt = annoPt('schedule'), all = [[sc.head, true], ...sc.rows.map((r) => [r, false]), ...(sc.total ? [[sc.total, true]] : [])];
  const nat = sc.head.map((_, i) => Math.max(...all.map(([r, b]) => textMm(r[i], pt, b))) + CELL_PAD);
  const min = sc.head.map((_, i) => Math.max(...all.map(([r, b]) => Math.max(0, ...String(r[i] ?? '').split(/\s+/).map((w) => textMm(w, pt, b)))) ) + CELL_PAD);
  return { nat, min: min.map((m, i) => Math.min(m, nat[i])) };
}
/** The column widths in mm for a table `width` wide: each column its text when the room allows (the spare spread over them all),
 *  else the long cells wrap and the short columns keep their size. */
function tableWidths(sc, width) {
  if (sc.widths && sc.widths.length === sc.head.length) return sc.widths.map((f) => f * width);   // a schedule that names its shares
  const { nat, min } = tableColumns(sc), sn = nat.reduce((a, b) => a + b, 0), sm = min.reduce((a, b) => a + b, 0);
  if (width >= sn) return nat.map((n) => n * width / sn);
  if (width <= sm) return min.map((n) => n * width / sm);
  const t = (width - sm) / (sn - sm);
  return nat.map((n, i) => min[i] + (n - min[i]) * t);
}
/** The table laid out for `width`: column starts, the lines of each cell and each row's height. */
function tableLayout(sc, width) {
  const pt = annoPt('schedule'), rowH = ROW_H(), K = annoK('schedule'), cw = tableWidths(sc, width);
  const lineH = pt * MM_PT * 1.15, at = cw.map((_, i) => cw.slice(0, i).reduce((a, b) => a + b, 0));
  const lay = (cells, bold) => { const lines = cells.map((c, i) => wrapCell(c, cw[i] - CELL_PAD, pt, bold)), n = Math.max(1, ...lines.map((l) => l.length)); return { lines, h: n === 1 ? rowH : rowH + (n - 1) * lineH }; };
  const head = lay(sc.head, true), rows = sc.rows.map((r) => lay(r, false)), total = sc.total ? lay(sc.total, true) : null;
  const foot = sc.foot ? wrapCell(sc.foot, width - CELL_PAD, pt, false) : null;   // MW.1259: a line under the table (what a filter left out)
  const lead = sc.lead ? wrapCell(sc.lead, width - CELL_PAD, pt, true) : null;   // MW.1473: a line over the table (who checked these figures)
  return { cw, at, head, rows, total, foot, lead, K, pt, lineH, h: (lead ? lead.length * lineH + 1.5 : 0) + head.h + rows.reduce((a, r) => a + r.h, 0) + (total ? total.h : 0) + (foot ? foot.length * lineH + 1.5 : 0), rowH };
}
/** A table's height on paper when it is `width` wide. */
const tableHeight = (sc, width) => tableLayout(sc, width).h;
function tableItems(sc, x, yTop, width) {
  const out = [], L = tableLayout(sc, width);
  const row = (r, y, bold) => r.lines.forEach((ls, i) => ls.forEach((s, k) => out.push({ t: 'text', s, x: x + L.at[i] + 1.5, y: y - L.rowH + 1.6 * L.K - k * L.lineH, size: L.pt, align: 'left', bold })));
  if (L.lead) { L.lead.forEach((s, k) => out.push({ t: 'text', s, x: x + 1.5, y: yTop - (k + 1) * L.lineH, size: L.pt, align: 'left', bold: true })); yTop -= L.lead.length * L.lineH + 1.5; }
  out.push({ t: 'line', pts: [[x, yTop], [x + width, yTop]], w: 0.35, g: 0 });
  row(L.head, yTop, true);
  out.push({ t: 'line', pts: [[x, yTop - L.head.h], [x + width, yTop - L.head.h]], w: 0.25, g: 0 });
  let y = yTop - L.head.h;
  for (const r of L.rows) { row(r, y, false); y -= r.h; out.push({ t: 'line', pts: [[x, y], [x + width, y]], w: 0.1, g: 0.6 }); }
  if (L.total) { row(L.total, y, true); y -= L.total.h; }
  out.push({ t: 'line', pts: [[x, y], [x + width, y]], w: 0.35, g: 0 });
  if (L.foot) { L.foot.forEach((s, k) => out.push({ t: 'text', s, x: x + 1.5, y: y - (k + 1) * L.lineH, size: L.pt, align: 'left', bold: false })); y -= L.foot.length * L.lineH + 1.5; }
  return { items: out, bottom: y };
}
/** The width a table wants on one line, and the least it can be (its widest word in each column). */
const tableWants = (sc) => { const c = tableColumns(sc); return { nat: c.nat.reduce((a, b) => a + b, 0), min: c.min.reduce((a, b) => a + b, 0) }; };

// ------------------------------------------------------------------------------------------------------------ sheets
function boundsOfScene(modelScene) {
  const scene = turnScene(modelScene);   // MW.246: a turned view's extent is in page axes
  if (scene.crop) return { x0: scene.crop[0], y0: scene.crop[1], x1: scene.crop[2], y1: scene.crop[3] };   // 0.6 DC.117: the crop is the view
  const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  const g = (x, y) => { if (x < b.x0) b.x0 = x; if (x > b.x1) b.x1 = x; if (y < b.y0) b.y0 = y; if (y > b.y1) b.y1 = y; };
  for (const w of scene.walls || []) for (const q of w.poly || []) g(q[0], q[1]);
  for (const c of [...(scene.cut || []), ...(scene.below || [])]) for (let i = 0; i + 1 < c.segs.length; i += 2) g(c.segs[i], c.segs[i + 1]);
  for (const s of scene.symbols || []) for (const q of s.poly || []) g(q[0], q[1]);
  for (const x of scene.grids || []) { g(x.a[0], x.a[1]); g(x.b[0], x.b[1]); }   // 0.6 DF.16
  for (const d of scene.drafting || []) for (const l of d.lines || []) for (const q of l) g(q[0], q[1]);   // 0.6 DC.117 (d)
  for (const d of scene.dims || []) if (d.key) for (const q of dimensionFootprint(d)) g(q[0], q[1]);
  for (const a of scene.annos || []) for (const sg of a.pick || []) { g(sg[0], sg[1]); g(sg[2], sg[3]); }   // FX.717
  if (scene.fillLegend?.rows?.length) { const r = scene.scale || 100, L = fillLegendLayout(scene.fillLegend), at = legendAnchor(scene, r); g(at[0] + L.w * r, at[1]); g(at[0], at[1] - L.h * r); }   // MW.1024
  if (!Number.isFinite(b.x0)) return null;
  const pad = scene.draftingView ? 3 * (scene.scale || 10) : Math.max(b.x1 - b.x0, b.y1 - b.y0) * 0.03 + 300;   // MW.236: a detail has 3 mm of paper round it, not 300 mm of building
  return { x0: b.x0 - pad, y0: b.y0 - pad, x1: b.x1 + pad, y1: b.y1 + pad };
}
/** The revisions a title block's rows show: the same list as the placed revision table (sheet-marks.js revisionRows), newest first. */
function titleRevisions(issues, spec) {
  const n = spec.titleBlockSpec?.place === 'right' ? spec.titleBlockSpec.revisions || 0 : 0;
  return n > 0 ? revisionRows(issues || [], spec.id || '', spec.clouds || [], { order: 'top', max: n }).map((r) => ({ letter: r.rev, date: r.date, note: r.text || r.issued })) : [];
}
/** A sheet: its frame, the title block along the bottom, its cells laid out left to right. */
function sheet(number, title, cells, { paper, project, date, titleBlock = null, fields = {}, margin = null, strip: more = [], info = {}, revisions = [] }) {   // strip: more texts for the built-in strip (client, drawn by, revision: SC.7)
  const [PW, PH] = PAPERS[paper] || PAPERS.tabloid;
  const m = margin ?? 10, strip = 18;
  let items = [], titleCut = [], area = null;
  if (titleBlock) {   // 0.9 SU.1123: a title block from the library (sheet-formats.js); the strip below is the built-in 'strip'
    const labels = Object.fromEntries(['project', 'client', 'drawn', 'checked', 'scale', 'date', 'revision'].map((k) => [k, tr('sf.field.' + k)]));
    labels.revisions = tr('sf.rev.heading');
    const tbi = titleBlockItems(titleBlock, { PW, PH, margin: m, number, title, project, date, fields, labels, madeWith: tr('res.sh.madewith'), info, revisions });
    items = tbi.items; titleCut = tbi.cut || []; area = tbi.room;
  } else {
  items.push({ t: 'line', pts: [[m, m], [PW - m, m], [PW - m, PH - m], [m, PH - m], [m, m]], w: 0.5, g: 0 });
  items.push({ t: 'line', pts: [[m, m + strip], [PW - m, m + strip]], w: 0.35, g: 0 });
  items.push({ t: 'line', pts: [[PW - m - 40, m], [PW - m - 40, m + strip]], w: 0.35, g: 0 });
  items.push({ t: 'text', s: number, x: PW - m - 20, y: m + 6, size: 18, bold: true });
  items.push({ t: 'text', s: title, x: m + 4, y: m + 10, size: 12, align: 'left', bold: true });
  items.push({ t: 'text', s: [project, ...more, date, tr('res.sh.madewith')].filter(Boolean).join('    '), x: m + 4, y: m + 4, size: 7, align: 'left', g: 0.25 });   // i18n-ignore: spacing between the strip's items
  }
  // MW.1144: the frame and title block's items are marked, so the CAD file of a sheet as laid out puts them on their own layer ('svg' = the person's own design, which that file leaves out)
  const tbMark = titleBlock?.place === 'svg' && parseTitleSvg(titleBlock.svg).ok ? 'svg' : true;
  items = items.map((it) => ({ ...it, tb: tbMark }));
  const room = [PW - 2 * m, PH - 2 * m - strip], cw = room[0] / Math.max(1, cells.length);
  const views = [];
  cells.forEach((c, i) => {
    const x = m + i * cw, y = m + strip;
    for (const it of c.draw(x + 6, y + 14, cw - 12, room[1] - 22)) items.push(it);
    views.push({ title: c.title, scale: c.scale, bb: c.bb || null, place: c.place || null });
    if (c.title) {
      items.push({ t: 'text', s: c.title, x: x + 6, y: y + 7, size: annoPt('title'), align: 'left', bold: true });   // 0.10 BK.10
      if (c.scale) items.push({ t: 'text', s: c.scale, x: x + 6, y: y + 3, size: annoPt('title') * 7 / 9, align: 'left', g: 0.25 });
      items.push({ t: 'line', pts: [[x + 6, y + 6], [x + Math.min(cw - 12, 90), y + 6]], w: 0.35, g: 0 });
    }
  });
  return { number, title, items, views, titleCut, size: [PW, PH], margin: m, area: area || [m, m + strip, PW - m, PH - m] };   // titleCut, area: for the checks of sheet-sets.js (never saved)
}
/** A drawing cell: content in its own millimetres with bounds, drawn at the scale that fits the space (or a shared one). */
/** MW.577: a view's box on the sheet grows to hold its flood lines (one below the building would else run over the title). */
function withFloods(bb, view) {
  const ys = (view.notes || []).filter((n) => n.t === 'flood').map((n) => n.y);
  return ys.length && !view.crop ? { ...bb, y0: Math.min(bb.y0, ...ys.map((y) => y - 200)), y1: Math.max(bb.y1, ...ys.map((y) => y + 300)) } : bb;
}
function drawCell(title, bb, units, drawWith, forced = null, minRatio = 0) {
  const W = Math.max(1, bb.x1 - bb.x0), H = Math.max(1, bb.y1 - bb.y0);
  const cell = { title, scale: null, bb, draw: null };
  cell.draw = (x, y, w, h) => {
    const sc = forced ? { ratio: forced, label: scaleLabel(units, forced) } : scaleFor(W, H, [w, h], units, minRatio);   // i18n-ignore: a scale ratio
    cell.scale = sc.label;
    const k = 1 / sc.ratio, ox = x + (w - W * k) / 2 - bb.x0 * k, oy = y + (h - H * k) / 2 - bb.y0 * k;
    cell.place = { P: at(k, ox, oy), ratio: sc.ratio, label: sc.label };
    return drawWith(at(k, ox, oy), k);
  };
  return cell;
}

export function buildSet(input, { paper = 'tabloid', units = 'ftin', project = '', date = '', strip = [], legend = false } = {}) {
  const [PW, PH] = PAPERS[paper] || PAPERS.tabloid;
  const roomFor = (n) => [(PW - 20) / n - 12, PH - 20 - 18 - 22];
  const opts = { paper, project, date, strip };
  const BUILDING = isMetric(units) ? 50 : 48;   // plans, elevations and sections no larger than 1:50 or a quarter inch to the foot
  const sheets = [];
  // plans: one level a sheet
  (input.plans || []).forEach((p, i) => {
    const bb = boundsOfScene(p.scene);
    if (!bb) return;
    // 0.10 BK.4 / BK.10 (the small-house run): a plan with a scale of its own (its view range) is drawn at it, as the elevations and sections are
    const c = drawCell(p.title, bb, units, (P, k) => planItems(p.scene, P, k), p.scene.scale > 0 ? p.scene.scale : null, BUILDING);
    const s = sheet('A-1' + String(i + 1).padStart(2, '0'), p.title, [c], opts);
    s.scale = c.scale;
    sheets.push(s);
  });
  // #1993: framing plans (input.framingPlans, rsu-sheets.js: a level's beams, members and columns seen from above), one level a sheet, S-1xx
  let framePlans = 0;   // the wall framing sheets (S-1xx too) are numbered on after these
  (input.framingPlans || []).forEach((p) => {
    const bb = boundsOfScene(p.scene);
    if (!bb) return;
    const c = drawCell(p.title, bb, units, (P, k) => planItems(p.scene, P, k), null, BUILDING);
    const s = sheet('S-1' + String(++framePlans).padStart(2, '0'), p.title, [c], opts);
    s.scale = c.scale;
    sheets.push(s);
  });
  // elevations: two a sheet, all at one scale (the one the largest fits)
  const els = (input.elevations || []).filter((e) => e.view?.bounds);
  if (els.length) {
    const ratio = Math.max(...els.map((e) => scaleFor(e.view.bounds.x1 - e.view.bounds.x0 + 1000, e.view.bounds.y1 - e.view.bounds.y0 + 1000, roomFor(2), units, BUILDING).ratio));
    for (let i = 0; i < els.length; i += 2) {
      const cells = els.slice(i, i + 2).map((e) => drawCell(e.title, withFloods(pad(e.view.bounds, e.view.crop?0:500), e.view), units, (P, k) => viewItems(e.view, P, k), e.view.scale || ratio));
      sheets.push(sheet('A-2' + String(i / 2 + 1).padStart(2, '0'), tr('res.sh.elevations'), cells, opts));
    }
  }
  // sections: two a sheet
  const secs = (input.sections || []).filter((e) => !e.placeOnly && e.view?.bounds);   // MW.1649: a view of chosen elements is only on its own sheet
  for (let i = 0; i < secs.length; i += 2) {
    const cells = secs.slice(i, i + 2).map((e) => drawCell(e.title, withFloods(pad(e.view.bounds, e.view.crop?0:500), e.view), units, (P, k) => viewItems(e.view, P, k), e.view.scale || null, BUILDING));
    sheets.push(sheet('A-3' + String(i / 2 + 1).padStart(2, '0'), tr('res.sh.sections'), cells, opts));
  }
  // schedules (0.15 FX.1293): every table as wide as its text wants (long cells wrap, never run into the next column), laid out in rows across the
  // sheet and down it, the spare width shared out so the tables use the room; a table taller than the sheet goes on ("continued"), its total under its last piece
  const AW = PW - 32, AH = PH - 60, GAP = 10, TH = annoPt('title') * 25.4 / 72 * 1.3 + 3;
  const blocks = [];
  for (const sc of (input.schedules || []).filter((x) => x.document)) {
    sheets.push(sheet('A-6'+String(sheets.length+1).padStart(2,'0'),sc.title,[{title:sc.title,draw:(x,y,w,h)=>documentItems(sc,x+(w-sc.document.width)/2,y+h)}],opts));
  }
  for (const sc of (input.schedules || []).filter((x) => !x.document && !x.placeOnly && x.rows.length)) {
    const width = Math.min(AW, tableWants(sc).nat), L = tableLayout(sc, width);
    const room = AH - TH - L.head.h - (L.total ? L.total.h : 0);
    let from = 0, n = 0;
    while (from < sc.rows.length) {
      let h = 0, to = from;
      while (to < sc.rows.length && (to === from || h + L.rows[to].h <= room)) h += L.rows[to++].h;
      const last = to >= sc.rows.length;
      blocks.push({ title: n ? tr('res.sh.continued', { title: sc.title }) : sc.title, sc: { head: sc.head, widths: sc.widths, rows: sc.rows.slice(from, to), total: last ? sc.total : null }, w: width });
      from = to; n++;
    }
  }
  const pages = [];   // each sheet: shelves of blocks side by side, the shelves one under the other
  for (const b of blocks) {
    b.h = TH + tableHeight(b.sc, b.w);
    let pg = pages[pages.length - 1], sh = pg && pg.shelves[pg.shelves.length - 1];
    if (sh && sh.w + GAP + b.w <= AW) { sh.items.push(b); sh.w += GAP + b.w; sh.h = Math.max(sh.h, b.h); continue; }
    if (!pg || pg.h + GAP + b.h > AH) { pg = { shelves: [], h: -GAP }; pages.push(pg); }
    pg.shelves.push({ items: [b], w: b.w, h: b.h }); pg.h += GAP + b.h;
  }
  pages.forEach((pg, i) => {
    const draw = (x, y, w, h) => {
      const out = []; let top = y + h;
      for (const sh of pg.shelves) {
        const sum = sh.items.reduce((a, b) => a + b.w, 0), grow = Math.min(1.5, (w - GAP * (sh.items.length - 1)) / sum);   // the spare room goes to the tables, up to half as wide again
        let bx = x;
        for (const b of sh.items) {
          const bw = b.w * Math.max(1, grow);
          out.push({ t: 'text', s: b.title, x: bx, y: top - TH + 3.5, size: annoPt('title'), align: 'left', bold: true });
          for (const it of tableItems(b.sc, bx, top - TH, bw).items) out.push(it);
          bx += bw + GAP;
        }
        top -= sh.h + GAP;
      }
      return out;
    };
    sheets.push(sheet('A-4' + String(i + 1).padStart(2, '0'), tr('res.sh.schedules'), [{ title: '', scale: null, draw }], opts));
  });
  // framing elevations: three walls a sheet, each at the scale its space allows
  const fr = (input.framing || []).filter((f) => f.pieces.length);
  for (let i = 0; i < fr.length; i += 3) {
    const cells = fr.slice(i, i + 3).map((f) => { const xs = f.pieces.filter((p) => p.box).flatMap((p) => [p.box.x0, p.box.x1]), zs = f.pieces.filter((p) => p.box).flatMap((p) => [p.box.z0, p.box.z1]); return drawCell(f.title, pad({ x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...zs), y1: Math.max(...zs) }, 300), units, (P) => framingItems(f, P)); });
    sheets.push(sheet('S-1' + String(i / 3 + 1 + framePlans).padStart(2, '0'), tr('res.sh.framing'), cells, opts));
  }
  // every sheet drawn once now (cells pick their scales as they draw)
  if (legend && sheets.length) legendSheet(sheets, input, opts);
  return sheets;
}
const pad = (b, p) => ({ x0: b.x0 - p, y0: b.y0 - p, x1: b.x1 + p, y1: b.y1 + p });
/** MW.1609: one legend for the whole set, in front of the plans, with the next free number of the documents series (A-6xx): the symbols,
 *  lines and hatches of every sheet. Added only when something is drawn. */
function legendSheet(sheets, input, opts) {
  const entries = collectSymbols([...(input.plans || []), ...(input.elevations || []), ...(input.sections || [])]), drawn = collectDrawn(sheets.flatMap((s) => s.items));
  if (!entries.length && !drawn.lines.length && !drawn.hatches.length) return;
  const have = new Set(sheets.map((s) => s.number));
  let n = 1;
  while (have.has('A-6' + String(n).padStart(2, '0'))) n++;
  const title = lw('sleg.set.title');
  const draw = (x, y, w, h) => sectionLegend(entries, drawn, { x, y: y + h, width: LEGEND_W - 4, words: (k) => lw('sleg.' + k), measure: measureMm, floor: y, dir: 1, right: x + w }).items;
  sheets.unshift(sheet('A-6' + String(n).padStart(2, '0'), title, [{ title: '', scale: null, draw }], opts));
}

/** 0.6 DF.19: a sheet arranged by hand (views-model.js CadCraft_Sheets): each view at its place (its middle, sheet mm) and
 *  scale (1:ratio; 0 = the plan's own scale (DC.117), else the largest standard scale that fits a third of the sheet), drawn from `input` as buildSet's (plans,
 *  elevations, sections, schedules carry `ref`). → { number, title, items, views: [{ i, kind, ref, box [x0, y0, x1, y1],
 *  ratio, label }], missing: [index of views whose drawing is gone] }. */
/** 0.8 EG.56: where the keynote legend sits on a sheet: a column down the right margin, 66 mm wide (arrangeSheet keeps the views out of it). */
export const LEGEND_W = 70;
export const legendBlock = (paper) => { const [PW, PH] = PAPERS[paper] || PAPERS.tabloid; return { x: PW - 16 - LEGEND_W + 4, y: PH - 22 }; };
export function composeSheet(spec, input, { paper = 'tabloid', units = 'ftin', project = '', date = '', info = {} } = {}) {
  const [PW, PH] = PAPERS[paper] || PAPERS.tabloid;
  const s = sheet(spec.number || '', spec.title || '', [], { paper, project, date, titleBlock: spec.titleBlockSpec || null, fields: spec.fields || {}, margin: spec.margin ?? null, info, revisions: titleRevisions(input.issues, spec) });   // 0.9 SU.1123   // 0.13 MW.83: info = the project's information words
  s.views = []; s.missing = []; s.uncut = [];
  const label = (r) => scaleLabel(units, r);
  const find = (kind, ref) => ((kind === 'view3d' ? [] : kind === 'plan' ? input.plans : kind === 'rcp' ? input.rcps : kind === 'callout' ? input.callouts : kind === 'drafting' ? input.draftings : kind === 'elevation' ? input.elevations : kind === 'interior' ? input.interiors : kind === 'section' ? input.sections : kind === 'unrolled' ? input.unrolled : kind === 'site' ? input.sites : kind === 'roofplan' ? input.roofplans : kind === 'buildup' ? input.buildups : input.schedules) || []).find((x) => x.ref === ref);
  const planLike = (kind) => kind === 'plan' || kind === 'rcp' || kind === 'callout' || kind === 'drafting';   // MW.236   // 0.6 DC.117: a ceiling plan and a callout draw as a plan
  const northPlaced = new Set((spec.marks || []).filter((m) => m.type === 'north').map((m) => m.view)), viewInfo = [];   // MW.318
  (spec.views || []).forEach((v, i) => {
    if (v.kind === 'view3d') { view3dItems(s, v, i, input, [PW, PH]); return; }   // 0.14 MW.353: a saved 3D view, as a picture
    let src = find(v.kind, v.ref);
    if (!src) { s.missing.push(i); return; }
    // MW.320: a view with a sun time of its own (a shadow study's frame): that time's shadow, the study's common extent, the date and time in its title
    // MW.1411: a view that keeps a named sun (or the project's) stands at that sun's date and time as it is now
    const named = v.sunId ? placedSunTime(v.sunId) : null, sunText = v.sunId ? (named ? named.date + '|' + named.minutes : '') : v.sun;
    const sun = sunText && planLike(v.kind) && !src.projected ? sunFrame(sunText) : null;
    // MW.760: an elevation or a section with a sun time of its own (a study's frame)
    const sunV = sunText && (v.kind === 'elevation' || v.kind === 'section' || src.projected) ? sunFrame(sunText) : null;
    const flat = planLike(v.kind) && !src.projected;   // MW.1486: a callout of a section or elevation draws as they do
    if (sunV && src.view?.sunAt) src = { ...src, view: { ...src.view, sunShadow: src.view.sunAt(sunV) }, title: src.title + ' · ' + sunV.date + ' ' + clockText(sunV.minutes) };
    if (sun && src.sunScene) src = { ...src, scene: src.sunScene(sun), title: src.title + ' · ' + sun.date + ' ' + clockText(sun.minutes) };
    let placeP = null;   // MW.1659: where a point of the view falls (what a markup of the view is placed with)
    let w, h, draw, ratio = 0, full = null, part = null, cut = null;   // MW.1529: the placement's own crop: `part` is what is drawn of `full`
    if (v.kind === 'schedule') {
      w = src.document?.width || Math.min(PW - 32, Math.max(130, tableWants(src).nat)); h = src.document?.height || tableHeight(src, w);   // 0.15 FX.1293: 130 mm as before, wider when its text wants it (it wraps past the paper)
      draw = (x0, y0) => src.document ? documentItems(src,x0,y0+h) : tableItems(src, x0, y0 + h, w).items;
    } else if (src.items) {   // MW.1507: the site plan, the roof plan and a build-up detail (sheet-drawn.js) bring their own extent and scales
      const fit = (r) => { const b = src.boundsAt(r); return (b.x1 - b.x0) / r <= PW - 60 && (b.y1 - b.y0) / r <= PH - 80; };
      ratio = v.ratio > 0 ? v.ratio : src.scales.find(fit) || src.scales[src.scales.length - 1];
      full = src.boundsAt(ratio); cut = cropBounds(full, v.crop);
      const bb = part = cut || full, k = 1 / ratio;
      w = (bb.x1 - bb.x0) * k; h = (bb.y1 - bb.y0) * k;
      draw = (x0, y0) => src.items(at(k, x0 - bb.x0 * k, y0 - bb.y0 * k), k);
    } else {
      const bb = sun?.box || (flat ? boundsOfScene(src.scene) : src.view?.bounds ? withFloods(pad(src.view.bounds, src.view.crop?0:500), src.view) : null);
      if (!bb) { s.missing.push(i); return; }
      let W = bb.x1 - bb.x0, H = bb.y1 - bb.y0;
      // 1:ratio as placed; else the view's own scale (0.6 DC.117); else the largest standard scale that fits a third of the sheet
      ratio = v.ratio > 0 ? v.ratio : src.scene?.scale > 0 ? src.scene.scale : src.view?.scale > 0 ? src.view.scale : scaleFor(W, H, [PW / 3, PH / 3], units, isMetric(units) ? 50 : 48).ratio;
      const k = 1 / ratio;
      full = bb; cut = cropBounds(full, v.crop); part = cut || full;
      W = part.x1 - part.x0; H = part.y1 - part.y0;
      w = W * k; h = H * k;
      draw = (x0, y0) => { const bb = part, P = at(k, x0 - bb.x0 * k, y0 - bb.y0 * k); placeP = flat && src.scene?.turn ? (q) => P(turnPt(q, src.scene.turn)) : P; return flat ? planItems(filterHidden(phaseSceneOf(src.scene, v.phase || src.scene?.phaseView, { pale: v.phase ? v.pale === true : src.scene?.phasePale === true, edges: wallPlanEdges })), P, k, { noNorth: northPlaced.has(i) }) : viewItems(v.phase && src.viewFor ? src.viewFor(v.phase, v.pale === true) : src.view, P, k); };
    }
    // MW.669: a view turned on this sheet is drawn upright about its middle, then turned; its title, scale and marks follow the turned outline
    const turn = v.kind === 'schedule' ? 0 : normDeg(v.turn || 0);
    let drawn = draw(v.x - w / 2, v.y - h / 2);
    if (cut) drawn = croppedItems(drawn, [v.x - w / 2, v.y - h / 2, v.x + w / 2, v.y + h / 2], [(cut.x1 - full.x1) / ratio, (cut.y1 - full.y1) / ratio]);
    if (turn) ({ w, h } = turnedSize(w, h, turn));
    const x0 = v.x - w / 2, y0 = v.y - h / 2;
    for (const it of turnSheetItems(drawn, [v.x, v.y], turn)) s.items.push(it);   // #1995: a loop, not push(...a): a view of a big model has more items than a call takes arguments ("Maximum call stack size exceeded")
    if(src.document){
      const prefix=v.ref.split(':')[0]+':',omitted=input.schedules.filter(p=>p.ref.startsWith(prefix)&&!spec.views.some(v=>v.kind==='schedule'&&v.ref===p.ref));
      if(omitted.length)s.items.push({t:'text',s:tr('asched.omitted',{n:omitted.length}),x:x0,y:y0-12,size:8,align:'left'});
    }
    // its title under it, underlined, the scale under that (as the set's cells)
    const look = typeOf(input.viewportTypes, v.type);   // MW.1529: the viewport type says what is drawn round the view
    if (look.frame) s.items.push({ t: 'line', pts: [[x0, y0], [x0 + w, y0], [x0 + w, y0 + h], [x0, y0 + h], [x0, y0]], w: 0.35, g: 0 });
    if (look.title) s.items.push({ t: 'text', s: src.title, x: x0, y: y0 - 6, size: annoPt('title'), align: 'left', bold: true });   // 0.10 BK.10
    if (look.line) s.items.push({ t: 'line', pts: [[x0, y0 - 7], [x0 + Math.min(w, 90), y0 - 7]], w: 0.35, g: 0 });
    if (ratio && look.scale) s.items.push({ t: 'text', s: src.label?.(ratio) || label(ratio), x: x0, y: y0 - (look.title || look.line ? 10 : 6), size: annoPt('title') * 7 / 9, align: 'left', g: 0.25 });
    if (flat) for (const it of scaleLegendItems(lookFor(src.scene?.lookKey), x0, y0 - 14, Math.max(w, 60))) s.items.push(it);   // MW.350: the number scale's legend under the plan it colours
    s.views.push({ i, kind: v.kind, ref: v.ref, title: src.title || v.ref, box: [x0, y0, x0 + w, y0 + h], ratio, label: ratio ? src.label?.(ratio) || label(ratio) : '', ...(turn ? { turn } : {}), ...(part ? { bb: part, full, flat: planLike(v.kind) && !src.projected } : {}) });
    if (placeP) Object.defineProperty(s.views[s.views.length - 1], 'place', { value: { P: placeP, turn, about: [v.x, v.y], clip: cut ? [v.x - w / 2, v.y - h / 2, v.x + w / 2, v.y + h / 2] : null } });   // MW.1659: not listed among the view's own fields
    viewInfo[i] = { src, ratio, turn, planLike: flat, box: [x0, y0, x0 + w, y0 + h] };   // MW.318
  });
  const fit = legendFitOpts(spec, paper), title = spec.legendTitle || 'Keynotes';   // i18n-ignore: the default heading; the editor passes the translated one
  if (spec.legend?.length) {
    const at = legendBlock(paper);
    // MW.222: a wrapped legend that runs into more columns moves left, so its last column stays in the margin column
    const x = fit.width ? at.x - (legendLayout(spec.legend, { ...fit, title }).columns.length - 1) * (fit.width + LEGEND_COLUMN_GAP) : at.x;
    s.items.push(...legendItems(spec.legend, { ...at, x, title, ...fit }));
  }
  if (spec.notes?.items?.length) {   // 0.10 BK.157: the standard notes go in the same column, under the legend
    const at = legendBlock(paper);
    s.items.push(...notesItems(spec.notes, { x: at.x, y: at.y - (spec.legend?.length ? legendHeight(spec.legend, { title, ...fit }) + 8 : 0), width: LEGEND_W, size: annoPt('text'), words: { title: tr('sheet.notes.title'), from: (v) => tr(v.unverified ? 'sheet.notes.from.unverified' : 'sheet.notes.from', v) } }));
  }
  if (spec.symbolLegend || spec.ownNotes?.length || spec.calcBlocks?.length) ownBlocks(s, spec, input, { paper, project, date, info, find });
  if (spec.clouds?.length || spec.marks?.length) sheetMarks(s, spec, input, { paper, units, viewInfo });   // MW.318
  if (drawingPalette.paper || drawingPalette.ink) {   // MW.345: the model's palette: the paper's colour under everything, the ink on lines, text and fills that have none of their own
    const ink = drawingPalette.ink, onDark = /^#(?:[89a-f])/i.test(drawingPalette.paper || '#fff') ? false : !!drawingPalette.paper;
    if (ink) for (const it of s.items) if ((it.t === 'line' || it.t === 'text') && !it.color) it.color = ink;
    if (onDark) for (const it of s.items) if (it.t === 'fill' && !it.color) it.color = ink || '#ffffff';
    if (drawingPalette.paper) s.items.unshift({ t: 'fill', polys: [[[0, 0], [PW, 0], [PW, PH], [0, PH]]], color: drawingPalette.paper });
  }
  for (const it of sheetMarkups(spec, s, input)) s.items.push(it);   // MW.1659: last, over everything
  applyDashes(s.items);   // MW.1687
  return s;
}
/** MW.318: revision clouds with their letters, and the marks: revision table, key plan (the right-hand column, or where dragged), scale bar and north mark (by their view). */
function sheetMarks(s, spec, input, { paper, units, viewInfo }) {
  const at0 = legendBlock(paper);
  const issues = input.issues || [];
  const current = spec.id ? ([...issues].reverse().map((i) => (i.sheets || []).find((x) => x.id === spec.id)).find(Boolean)?.rev || '') : '';
  for (const it of cloudItems(spec.clouds || [], { show: spec.cloudShow || 'current', current })) s.items.push(it);
  s.blocks ||= [];
  let cursor = Math.min(at0.y + 3 - (spec.legend?.length ? legendHeight(spec.legend, { title: 'K', ...legendFitOpts(spec, paper) }) + 8 : 0) - (spec.notes?.items?.length ? notesHeight(spec.notes, { width: LEGEND_W, size: annoPt('text') }) + 8 : 0), ...s.blocks.map((b) => b.box[1] - 6));
  const [PW] = PAPERS[paper] || PAPERS.tabloid;
  (spec.marks || []).forEach((m, n) => {
    const key = 'mark:' + n, vi = viewInfo[m.view], free = m.x !== undefined;
    if (m.type === 'revtable') {
      const width = 66, x = free ? m.x : PW - 12 - width, y = free ? m.y : cursor;
      const rows = revisionRows(issues, spec.id || '', spec.clouds || [], { order: m.order, max: m.max });
      const t = revisionTable(rows, { x, y, width, words: (k) => tr('smark.rev.' + k) });
      for (const it of t.items) s.items.push(it);
      s.blocks.push({ key, box: [x, y - t.height, x + width, y] });
      if (!free) cursor -= t.height + 8;
    } else if (m.type === 'keyplan') {
      const src = vi?.src, sc = src?.scene ? turnScene(src.scene) : null;
      const pts = sc ? (sc.walls || []).flatMap((w) => w.poly || []).map((p) => turnPt(p, vi.turn || 0)) : [];
      if (pts.length < 3) return;
      let bb = boundsOfScene(src.scene);
      if (bb && vi.turn) { const c = [[bb.x0, bb.y0], [bb.x1, bb.y0], [bb.x1, bb.y1], [bb.x0, bb.y1]].map((p) => turnPt(p, vi.turn)), xs = c.map((p) => p[0]), ys = c.map((p) => p[1]); bb = { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) }; }   // MW.669
      const width = 44, height = 34, x = free ? m.x : PW - 12 - width, y = free ? m.y : cursor - 4;
      const kp = keyPlan(hull(pts), bb ? [bb.x0, bb.y0, bb.x1, bb.y1] : null, { x, y, width, height, words: (k) => tr('smark.key.' + k) });
      for (const it of kp.items) s.items.push(it);
      s.blocks.push({ key, box: [x, y - height, x + width, y] });
      if (!free) cursor -= kp.height + 8;
    } else if (m.type === 'scalebar') {
      if (!vi?.ratio) return;
      const bar = scaleBar(vi.ratio, isMetric(units) ? 'm' : 'ft'), x = free ? m.x + 2 : vi.box[2] - bar.total - 4, y = free ? m.y - 5 : vi.box[1] - 14;
      for (const it of scaleBarItems(bar, { x, y })) s.items.push(it);
      s.blocks.push({ key, box: [x - 2, y - 2, x + bar.total + 8, y + 5] });
    } else if (m.type === 'north') {
      const sc0 = vi?.src?.scene, north = sc0 ? turnScene(sc0).north || (sc0.trueNorth ? turnPt(sc0.trueNorth, sc0.turn || 0) : null) : null;
      if (!north) return;
      const A = northArrowOf(turnPt(north, vi.turn || 0)), r = 6, x = free ? m.x + r : vi.box[2] - r - 2, y = free ? m.y - r : vi.box[3] + r + 4;
      for (const it of northItems(A, { x, y, r })) s.items.push(it);
      s.blocks.push({ key, box: [x - r, y - r, x + r + 4, y + r] });
    }
  });
}
/** MW.1529: a cropped placement: everything of the view clipped to `rect`; its north mark moves by `d` to the crop's corner, outside the clip. */
function croppedItems(items, rect, d) {
  const out = [{ t: 'clip', rect }], marks = [];
  for (const it of items) {
    if (!it.northMark) { out.push(it); continue; }
    const move = (p) => [p[0] + d[0], p[1] + d[1]];
    marks.push(it.t === 'line' ? { ...it, pts: it.pts.map(move) } : it.t === 'fill' ? { ...it, polys: it.polys.map((q) => q.map(move)) } : { ...it, x: it.x + d[0], y: it.y + d[1] });
  }
  out.push({ t: 'unclip' });
  for (const m of marks) out.push(m);
  return out;
}
const northArrowOf = (north) => northArrow(north);
const measureMm = (text, size, bold) => textW(text, size) / PT * (bold ? 1.08 : 1);
/** MW.222: the wrap of a sheet's keynote legend: {} for a sheet without one (one line an entry, as before). */
export function legendFitOpts(spec, paper) {
  if (!spec.legendFit) return {};
  const [PW] = PAPERS[paper] || PAPERS.tabloid, width = LEGEND_W - 2;
  return { width, maxHeight: spec.legendFit.max || 0, maxColumns: Math.max(1, Math.floor((PW - 32) / (width + LEGEND_COLUMN_GAP))), measure: (t, size) => measureMm(t, size) };
}
/** MW.222: how wide the strip down the right margin is that "Arrange for me" keeps the views out of. */
export function sideWidth(spec, paper) {
  let w = spec.legend?.length || spec.notes?.items?.length ? LEGEND_W : 0;
  if (spec.legend?.length && spec.legendFit) { const fit = legendFitOpts(spec, paper), n = legendLayout(spec.legend, { ...fit, title: 'K' }).columns.length; w = Math.max(w, LEGEND_W + (n - 1) * (fit.width + LEGEND_COLUMN_GAP)); }
  if (spec.symbolLegend && spec.symbolLegend.x === undefined) w = Math.max(w, LEGEND_W);
  for (const p of spec.ownNotes || []) if (p.x === undefined) w = Math.max(w, p.width || p.columns * COLUMN_W);
  for (const p of spec.calcBlocks || []) if (p.x === undefined) w = Math.max(w, p.width || CALC_W);   // MW.565
  return w;
}
/** MW.222: the symbol legend and the note sets: in the right-hand column under what is there, or where each was dragged. */
function ownBlocks(s, spec, input, { paper, project, date, info, find }) {
  const [PW] = PAPERS[paper] || PAPERS.tabloid, at = legendBlock(paper), floor = 10 + 18 + 4;
  const fit = legendFitOpts(spec, paper), title = spec.legendTitle || 'Keynotes';   // i18n-ignore: the default heading
  let cursor = at.y + 3;   // the top of the next block in the column
  if (spec.legend?.length) cursor -= legendHeight(spec.legend, { title, ...fit }) + 8;
  if (spec.notes?.items?.length) cursor -= notesHeight(spec.notes, { width: LEGEND_W, size: annoPt('text') }) + 8;
  s.blocks = []; s.overflow = []; s.unfilled = [];
  if (spec.symbolLegend) {
    const entries = collectSymbols(s.views.map((v) => find(v.kind, v.ref)).filter(Boolean));
    const sym = spec.symbolLegend, free = sym.x !== undefined, width = LEGEND_W - 4, x = free ? sym.x : at.x, y = free ? sym.y : cursor, words = (k) => lw('sleg.' + k);
    // MW.1609: with lines or hatches on, the legend has sections and wraps into columns; a record saved without them draws as before
    const lg = sym.lines || sym.fills
      ? sectionLegend(entries, collectDrawn(s.items), { x, y, width, words, measure: measureMm, floor: Math.max(floor - 4, (s.area?.[1] || 0) + 2), columns: sym.columns || 0, dir: free ? 1 : -1, right: PW - 12, lines: !!sym.lines, fills: !!sym.fills })
      : symbolLegend(entries, { x, y, width, words, measure: measureMm });
    for (const it of lg.items) s.items.push(it);
    if (lg.height) { const x0 = lg.x0 ?? x; s.blocks.push({ key: 'symbols', box: [x0, y - lg.height, x0 + lg.width, y] }); if (!free) cursor -= lg.height + 6; }
  }
  const values = { ...info, date, 'sheet.number': spec.number || '', 'sheet.title': spec.title || '' };
  if (!values['project.name'] && project) values['project.name'] = project;
  (spec.ownNotes || []).forEach((p, i) => {
    const set = (input.noteSets || []).find((x) => x.id === p.set);
    if (!set) return;
    const free = p.x !== undefined, width = p.width || p.columns * COLUMN_W, x = free ? p.x : PW - 12 - width, y = free ? p.y : cursor;
    const lay = layOutNotes(set, { width: width - 2, height: Math.max(0, y - floor), columns: p.columns, size: annoPt('text'), measure: measureMm, values, skip: p.from || 0 });
    for (const it of ownNotesItems(lay, { x, y })) s.items.push(it);
    s.blocks.push({ key: 'notes:' + i, box: [x, y - Math.max(6, lay.height), x + width, y] });
    if (lay.overflow) s.overflow.push({ i, name: set.name, n: lay.overflow });
    s.unfilled.push(...lay.unfilled);
    if (!free && lay.height) cursor -= lay.height + 6;
  });
  // MW.565: calculation blocks: worked out against the model every time the sheet is drawn (input.calcRun(text) → { rows, error }), never kept
  (spec.calcBlocks || []).forEach((p, i) => {
    const set = (input.calcSets || []).find((x) => x.id === p.set);
    if (!set) return;
    const free = p.x !== undefined, width = p.width || CALC_W, x = free ? p.x : PW - 12 - width, y = free ? p.y : cursor;
    let calc = { rows: [], error: '' };
    try { calc = typeof input.calcRun === 'function' ? input.calcRun(set.text) : { rows: [], error: tr('sheet.calc.noengine') }; } catch (e) { calc = { rows: [], error: String(e.message || e) }; }
    if (calc.error === 'no engine') calc = { rows: calc.rows, error: tr('sheet.calc.noengine') };   // i18n-ignore: error code compared with the engine result, worded through tr on this line
    const lay = layOutCalc(set, calc, { width, height: Math.max(0, y - floor), size: annoPt('text'), measure: measureMm });
    for (const it of calcItems(lay, { x, y })) s.items.push(it);
    s.blocks.push({ key: 'calc:' + i, box: [x, y - Math.max(6, lay.height), x + width, y] });
    if (lay.overflow) s.overflow.push({ i, name: set.name, n: lay.overflow, calc: true });
    if (!free && lay.height) cursor -= lay.height + 6;
  });
  s.unfilled = [...new Set(s.unfilled)];
}
/** 0.14 MW.353: the box of a placed 3D view, mm (no scale: the box has a size of its own). */
export const view3dBox = (v, [PW, PH]) => { const size = (x, d, max) => Math.min(max - 20, Math.max(20, Number(x) > 0 ? Number(x) : d)); return [size(v.w, 160, PW), size(v.h, 110, PH)]; };
/** MW.1631: the line drawing as sheet items: cut faces, then the pale lines, the creases (light) and the outlines and cuts (heavier). */
export function view3dLineItems({ lines, fills }, x, y) {
  const out = fills.map((loops) => ({ t: 'fill', polys: loops.map((l) => l.map((q) => [x + q[0], y + q[1]])), g: 0.82 }));
  for (const [pen, w, g] of [[2, 0.13, 0.65], [0, 0.18, 0.2], [1, 0.35, 0]]) for (const l of lines) if (l[4] === pen) out.push({ t: 'line', pts: [[x + l[0], y + l[1]], [x + l[2], y + l[3]]], w, g });
  return out;
}
const WORDS_3D = { 'model.sh.3d.toobig': 'Too many faces for lines: the picture is shown' };
const tr3d = (k) => { const s = tr(k); return s === k ? WORDS_3D[k] : s; };
/** 0.14 MW.353: the picture of the saved 3D view (input.views3d, sheet-3d.js) in a framed box with its name under it; a view that was deleted or renamed leaves the box, saying so. */
function view3dItems(s, v, i, input, paperSize) {
  const [w, h] = view3dBox(v, paperSize), x0 = v.x - w / 2, y0 = v.y - h / 2, src = (input.views3d || []).find((x) => x.ref === v.ref);
  // 0.16 MW.1631: Lines = the view as line work; above the triangle limit, or when it cannot be made, the picture stays and the box says so
  const drawing = v.draw === 'lines' && src?.lines ? src.lines(w, h) : null, asLines = !!drawing?.lines;
  const pic = src && !asLines ? src.picture(w, h) : null;
  if (asLines) s.items.push(...view3dLineItems(drawing, v.x, v.y));
  else if (pic) s.items.push({ t: 'image', image: pic.image, w: pic.w, h: pic.h, opacity: 1, href: pic.href, name: src.title, m: [w / pic.w, 0, 0, -h / pic.h, x0, y0 + h] });
  else s.items.push({ t: 'text', s: tr(src ? 'model.sh.3d.nopicture' : 'model.sh.3d.gone', { name: v.ref }), x: v.x, y: v.y, size: annoPt('text'), align: 'center' });
  if (drawing?.tooBig) s.items.push({ t: 'text', s: tr3d('model.sh.3d.toobig'), x: v.x, y: y0 + 3, size: annoPt('text'), align: 'center' });
  if (!src) s.missing.push(i);
  if (pic?.uncut || (asLines && drawing.uncut)) s.uncut.push(v.ref);   // MW.911: the sheet's problems line names the view
  s.items.push({ t: 'line', pts: [[x0, y0], [x0 + w, y0], [x0 + w, y0 + h], [x0, y0 + h], [x0, y0]], w: 0.25, g: 0 });
  s.items.push({ t: 'text', s: v.ref, x: x0, y: y0 - 6, size: annoPt('title'), align: 'left', bold: true });
  s.items.push({ t: 'line', pts: [[x0, y0 - 7], [x0 + Math.min(w, 90), y0 - 7]], w: 0.35, g: 0 });
  s.items.push({ t: 'text', s: tr('model.sh.3d.noscale'), x: x0, y: y0 - 10, size: annoPt('title') * 7 / 9, align: 'left', g: 0.25 });
  s.views.push({ i, kind: v.kind, ref: v.ref, title: src?.title || v.ref, box: [x0, y0, x0 + w, y0 + h], ratio: 0, label: tr('model.sh.3d.noscale') });
}
/** 0.8 EG.56: "Arrange for me". Picks ONE standard scale for the sheet's drawn views (the largest from the list, but never larger than 1:48 / 1:50, at which every
 *  view fits the free area) and shelf-packs them: tallest first, left to right, each row's views sharing a baseline, a label strip under every view.
 *  Schedules keep their size. → { views (the spec's views with new x, y, ratio), ratio, label, fits, rows }. Nothing is dropped: if even the smallest scale
 *  does not fit, `fits` is false and the views run past the top (the person changes the paper). */
/** MW.1507: note sets in columns that fill the page, going on over next sheets. → [{ ownNotes: [{ set, columns, x, y, width, from? }] }] */
export function noteFlow(sets, { paper = 'tabloid', values = {} } = {}) {
  const [PW, PH] = PAPERS[paper] || PAPERS.tabloid, floor = 10 + 18 + 4, x = 16, top = PH - 18, width = PW - 32;
  const columns = Math.max(1, Math.min(MAX_COLUMNS, Math.floor(width / COLUMN_W)));
  const pages = [];
  let page = null, y = top;
  const turn = () => { page = { ownNotes: [] }; pages.push(page); y = top; };
  for (const set of sets) {
    let from = 0;
    for (let n = 0; n < 40; n++) {
      if (!page || y - floor < 30 || page.ownNotes.length >= MAX_PLACED) turn();
      const lay = layOutNotes(set, { width: width - 2, height: y - floor, columns, size: annoPt('text'), measure: measureMm, values, skip: from });
      if (lay.more && lay.next === from && page.ownNotes.length) { turn(); continue; }
      page.ownNotes.push({ set: set.id, columns, x, y, width, ...(from ? { from } : {}) });
      y -= lay.height + 8;
      if (!lay.more || lay.next === from) break;
      from = lay.next; y = floor;
    }
  }
  return pages;
}
export function arrangeSheet(spec, input, { paper = 'tabloid', units = 'ftin', gap = 8, small = false, ratio: asked = 0 } = {}) {
  const [PW, PH] = PAPERS[paper] || PAPERS.tabloid;
  let side = sideWidth(spec, paper);
  if ((spec.symbolLegend?.lines || spec.symbolLegend?.fills) && spec.symbolLegend.x === undefined && (spec.views || []).length) {   // MW.1609: a legend that wraps needs the width of all its columns
    const probe = composeSheet({ ...spec, views: spec.views.map((v) => ({ ...v, x: PW / 3, y: PH / 2, ratio: v.kind === 'schedule' || v.kind === 'view3d' ? 0 : v.ratio })) }, input, { paper, units });
    const box = probe.blocks?.find((b) => b.key === 'symbols')?.box;
    if (box) side = Math.max(side, box[2] - box[0] + 4);
  }
  let left = 16, right = PW - 16 - side, bottom = 10 + 18 + 6, top = PH - 14;
  const strip = 14;
  if (spec.titleBlockSpec?.place === 'svg') {   // 0.9 D8.17: the person's own design says where the views go (its drawing-area rectangle, else inside the border)
    const p = parseTitleSvg(spec.titleBlockSpec.svg);
    if (p.ok) { const r = svgTitleItems(p, { PW, PH }).room; left = r[0] + 6; right = r[2] - 6 - side; bottom = r[1] + 6; top = r[3] - 4; }
  }
  // MW.1507: a sheet of one of these kinds alone has its own scales (the 1:48 / 1:50 cap is lifted for enlarged plans and build-ups)
  const metric = isMetric(units), kinds = new Set((spec.views || []).map((v) => v.kind)), one = kinds.size === 1 ? [...kinds][0] : '';
  const own = one === 'site' ? scalesOf('site', metric) : one === 'buildup' ? scalesOf('buildup', metric) : one === 'callout' ? (metric ? [20, 25, 50, 100, 200] : [24, 32, 48, 64, 96]) : one === 'roofplan' ? scalesOf('roof', metric) : null;
  const list = own ? own.map((r) => ({ ratio: r, label: scaleLabel(units, r) })) : (small ? [...(metric ? SMALL_SCALES.mm : SMALL_SCALES.ftin), ...SCALES[metric ? 'mm' : 'ftin']] : SCALES[metric ? 'mm' : 'ftin']).map(([r, l]) => ({ ratio: r, label: l })).filter((x) => x.ratio >= (small ? 1 : metric ? 50 : 48)).filter((x, i, all) => all.findIndex((y) => y.ratio === x.ratio) === i).sort((a, b) => a.ratio - b.ratio);
  const attempt = (ratio) => {
    const v2 = (spec.views || []).map((v) => ({ ...v, ratio: v.kind === 'schedule' || v.kind === 'view3d' ? 0 : ratio }));
    const c = composeSheet({ ...spec, views: v2 }, input, { paper, units });
    const items = c.views.map((x) => ({ i: x.i, w: x.box[2] - x.box[0], h: x.box[3] - x.box[1] })).sort((a, b) => b.h - a.h || a.i - b.i);
    let x = left, y = bottom, rowH = 0, rows = 1;
    for (const it of items) {
      if (x > left && x + it.w > right) { x = left; y += rowH + strip + gap; rowH = 0; rows++; }
      it.x0 = x; it.y0 = y + strip; x += it.w + gap; rowH = Math.max(rowH, it.h);
    }
    const used = y + strip + rowH;
    for (const it of items) { const v = v2[it.i]; v.x = Math.round((it.x0 + it.w / 2) * 10) / 10; v.y = Math.round((it.y0 + it.h / 2) * 10) / 10; }
    return { views: v2, fits: used <= top && items.every((it) => it.w <= right - left), rows };
  };
  if (asked > 0) return { ...attempt(asked), ratio: asked, label: scaleLabel(units, asked) };   // MW.1649: a scale the person chose
  let pick = null;
  for (const sc of list) { const r = attempt(sc.ratio); if (r.fits) { pick = { ...r, ratio: sc.ratio, label: sc.label }; break; } }
  if (!pick) { const sc = list[list.length - 1] || { ratio: 100, label: '1:100' }; pick = { ...attempt(sc.ratio), ratio: sc.ratio, label: sc.label }; }
  return pick;
}
/** A sheet with its frame and title block and nothing in it (the caller adds items). */
export const blankSheet = (number, title, opts = {}) => sheet(number, title, [], { paper: 'tabloid', ...opts });
/** One plan on its own sheet; `extra` = more plan points the drawing must take in (what is measured on it). */
export function planSheet(number, title, scene, { paper = 'tabloid', units = 'ftin', project = '', date = '', extra = [] } = {}) {
  if (scene?.hand) scene = { ...scene, hand: null };   // MW.69: a takeoff sheet is measured on: always ruled
  const T = scene?.turn || 0;   // MW.246: the takeoff plan is drawn as the view shows it; what is measured on it turns along
  let bb = boundsOfScene(scene);
  for (const q of extra.map((p) => turnPt(p, T))) { if (!bb) bb = { x0: q[0] - 1000, y0: q[1] - 1000, x1: q[0] + 1000, y1: q[1] + 1000 }; bb = { x0: Math.min(bb.x0, q[0] - 300), y0: Math.min(bb.y0, q[1] - 300), x1: Math.max(bb.x1, q[0] + 300), y1: Math.max(bb.y1, q[1] + 300) }; }
  if (!bb) return null;
  const c = drawCell(title, bb, units, (P, k) => planItems(scene, P, k), null, isMetric(units) ? 50 : 48);
  const s = sheet(number, title, [c], { paper, project, date });
  const at0 = s.views[0].place;
  s.place = T ? { ...at0, P: (q) => at0.P(turnPt(q, T)) } : at0;
  if (scene.markups?.length) { const a = s.place.P([0, 0]), b = s.place.P([1000, 0]); for (const it of toSheet(scene.markups, s.place.P, Math.hypot(b[0] - a[0], b[1] - a[1]) / 1000)) s.items.push(it); }   // MW.1659
  return s;
}

// ------------------------------------------------------------------------------------------------------------ PDF / SVG
const PT = 72 / 25.4;
const HW = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
const textW = (s, size) => { let w = 0; for (const ch of String(s)) { const c = ch.charCodeAt(0); w += c >= 32 && c <= 126 ? HW[c - 32] : 556; } return w / 1000 * size; };
function lit(s) {
  const map = { '²': 0xb2, '³': 0xb3, '°': 0xb0, '×': 0xd7, '—': 0x97, '–': 0x96, '’': 0x92, '“': 0x93, '”': 0x94, '…': 0x85, '½': 0xbd, '¼': 0xbc, '¾': 0xbe };
  let out = '';
  for (const ch of String(s)) {
    let c = map[ch] ?? ch.codePointAt(0);
    if (c > 0xff || (c >= 0x7f && c < 0xa0 && map[ch] === undefined) || c < 0x20) c = 0x3f;
    out += c === 0x28 || c === 0x29 || c === 0x5c ? '\\' + String.fromCharCode(c) : c >= 0x20 && c < 0x7f ? String.fromCharCode(c) : '\\' + c.toString(8).padStart(3, '0');
  }
  return '(' + out + ')';
}
const num = (v) => { const s = (Math.abs(v) < 5e-5 ? 0 : v).toFixed(3); return s.replace(/\.?0+$/, '') || '0'; };
const coord = v => String(Number(v.toFixed(6)));
function pageOps(items, names = new Map()) {
  const ops = ['1 J 1 j'];
  let layer = false;
  for (const it of items) {
    if (!!it.markup !== layer) { layer = !!it.markup; ops.push(layer ? '/OC /MK BDC' : 'EMC'); }   // MW.1659
    if (it.t === 'image') { const nm = names.get(it); if (nm) ops.push(PDFI.drawOps({ im: nm.im, gs: nm.gs, cm: PDFI.unitMatrix(it.m, it.w, it.h).map((v) => v * PT) })); continue; }
    if (it.t === 'fill') { ops.push(it.color ? colorRgb(it.color).map(coord).join(' ') + ' rg' : num(it.g) + ' g'); for (const p of it.polys) { p.forEach((q, i) => ops.push(coord(q[0] * PT) + ' ' + coord(q[1] * PT) + (i ? ' l' : ' m'))); ops.push('h'); } ops.push('f*'); }
    else if (it.t === 'line') { ops.push(num(it.w * PT) + ' w ' + (it.color ? colorRgb(it.color).map(coord).join(' ') + ' RG ' : num(it.g || 0) + ' G ') + (it.dash ? '[' + it.dash.map((d) => num(d * PT)).join(' ') + '] 0 d' : '[] 0 d')); it.pts.forEach((q, i) => ops.push(coord(q[0] * PT) + ' ' + coord(q[1] * PT) + (i ? ' l' : ' m'))); ops.push('S'); }
    else if (it.t === 'clip' && it.poly) ops.push('q ' + it.poly.map((q, i) => coord(q[0] * PT) + ' ' + coord(q[1] * PT) + (i ? ' l' : ' m')).join(' ') + ' h W n');   // i18n-ignore: PDF operators (MW.669: a crop turned on its sheet)
    else if (it.t === 'clip') { const [x0, y0, x1, y1] = it.rect; ops.push('q ' + [x0, y0, x1 - x0, y1 - y0].map((v) => num(v * PT)).join(' ') + ' re W n'); }   // i18n-ignore: PDF operators
    else if (it.t === 'unclip') ops.push('Q');
    else if (it.t === 'text') {
      const w = textW(it.s, it.size), dx = it.align === 'left' ? 0 : it.align === 'right' ? -w : -w / 2, rot = it.rot || 0, c = Math.cos(rot), sn = Math.sin(rot);
      ops.push('BT /' + (it.bold ? 'F2' : 'F1') + ' ' + num(it.size) + ' Tf ' + (it.color ? colorRgb(it.color).map(coord).join(' ') + ' rg ' : num(it.g || 0) + ' g ') + [c, sn, -sn, c, it.x * PT + dx * c, it.y * PT + dx * sn].map(num).join(' ') + ' Tm ' + lit(it.s) + ' Tj ET');   // i18n-ignore: PDF text operators
    }
  }
  if (layer) ops.push('EMC');
  return ops.join('\n');
}
export function setPdf(sheets, { paper = 'tabloid', title = '', attach = null, outline = false } = {}) {   // MW.301: outline = a bookmark per sheet, 'number title'
  const [PW, PH] = PAPERS[paper] || PAPERS.tabloid;
  const enc = (s) => Uint8Array.from(String(s), (c) => c.charCodeAt(0) & 0xff);
  const n = sheets.length, objs = [];
  // 1 catalog, 2 pages, 3 F1, 4 F2, 5 info, then a page + its contents for each sheet, then an attachment's file spec + stream,
  // then (0.8 D8.8 round 5) each picture's image objects and opacity states
  const fsNo = 6 + 2 * n;
  let next = fsNo + (attach ? 2 : 0);
  const names = new Map(), pageRes = [], imgObjs = [];
  sheets.forEach((s, i) => {
    const xo = [], gs = [];
    for (const it of s.items) {
      if (it.t === 'image' && it.logo && !it.image) it.image = logoImageFor(it.href);   // a title block logo: the picture decoded by logo-image.js (none yet = not drawn in the PDF)
      if (it.t !== 'image' || !it.image) continue;
      const k = imgObjs.length, made = PDFI.imageObjects(it.image, next);
      const nm = { im: 'Im' + k, gs: null };
      xo.push('/' + nm.im + ' ' + next + ' 0 R'); imgObjs.push(...made.objs); next += made.objs.length;
      if ((it.opacity ?? 1) < 1) { nm.gs = 'GS' + k; gs.push('/' + nm.gs + ' ' + next + ' 0 R'); imgObjs.push({ dict: PDFI.gsDict(it.opacity), data: null }); next += 1; }
      names.set(it, nm);
    }
    pageRes[i] = (xo.length ? ' /XObject << ' + xo.join(' ') + ' >>' : '') + (gs.length ? ' /ExtGState << ' + gs.join(' ') + ' >>' : '');
  });
  objs.push('<< /Type /Catalog /Pages 2 0 R' + (attach ? ` /Names << /EmbeddedFiles << /Names [${lit(attach.name)} ${fsNo} 0 R] >> >>` : '') + ' >>');
  objs.push('<< /Type /Pages /Kids [' + sheets.map((_, i) => (6 + 2 * i) + ' 0 R').join(' ') + '] /Count ' + n + ' >>');
  objs.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  objs.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  objs.push('<< /Title ' + lit(title) + ' /Producer (BimCraft) >>');   // i18n-ignore: PDF metadata (the program's name)
  const streams = [], streamHead = [];
  sheets.forEach((s, i) => {
    const [pw, ph] = PAPERS[s.paper] || [PW, PH];   // MW.269: a sheet that names its own paper is printed on it (your own sheets in one set)
    objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(pw * PT)} ${num(ph * PT)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >>${pageRes[i]}${s.items.some((x) => x.markup) ? ' /Properties << /MK ##OCG## 0 R >>' : ''} >> /Contents ${7 + 2 * i} 0 R >>`);
    const body = enc(pageOps(s.items, names));
    objs.push(null); streams[objs.length - 1] = body;
  });
  if (attach) {
    objs.push(`<< /Type /Filespec /F ${lit(attach.name)} /UF ${lit(attach.name)} /Desc ${lit(attach.desc || '')} /EF << /F ${fsNo + 1} 0 R >> >>`);
    objs.push(null); streams[objs.length - 1] = attach.bytes;
    streamHead[objs.length - 1] = `/Type /EmbeddedFile /Subtype /${String(attach.mime || 'application/octet-stream').replace(/\//g, '#2F')} /Params << /Size ${attach.bytes.length} >> `;
  }
  for (const o of imgObjs) {
    if (o.data) { objs.push(null); streams[objs.length - 1] = o.data; streamHead[objs.length - 1] = o.dict + ' '; }
    else objs.push(o.dict);
  }
  if (outline && n) {   // MW.301: the outline (bookmarks): a root and one entry per page, each pointing at its page
    const root = objs.length + 1, pageNo = (i) => 6 + 2 * i;
    objs[0] = objs[0].slice(0, -3) + ' /Outlines ' + root + ' 0 R /PageMode /UseOutlines >>';
    objs.push('<< /Type /Outlines /First ' + (root + 1) + ' 0 R /Last ' + (root + n) + ' 0 R /Count ' + n + ' >>');
    sheets.forEach((s, i) => objs.push('<< /Title ' + lit(String(s.number || '') + (s.number && s.title ? ' ' : '') + String(s.title || '')) + ' /Parent ' + root + ' 0 R /Dest [' + pageNo(i) + ' 0 R /Fit]' + (i ? ' /Prev ' + (root + i) + ' 0 R' : '') + (i < n - 1 ? ' /Next ' + (root + i + 2) + ' 0 R' : '') + ' >>'));
  }
  if (sheets.some((x) => x.items.some((it) => it.markup))) {   // MW.1659: one "Markups" layer for the document, on by default
    objs.push('<< /Type /OCG /Name (Markups) >>');   // i18n-ignore: the PDF layer's name
    const ocg = objs.length;
    objs[0] = objs[0].slice(0, -3) + ` /OCProperties << /OCGs [${ocg} 0 R] /D << /Order [${ocg} 0 R] /ON [${ocg} 0 R] >> >> >>`;
    for (let i = 0; i < n; i++) objs[5 + 2 * i] = objs[5 + 2 * i].replace('##OCG##', String(ocg));
  }
  const parts = [], offs = [];
  let size = 0;
  const put = (b) => { parts.push(b); size += b.length; };
  put(enc('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n'));   // i18n-ignore: PDF syntax
  objs.forEach((o, i) => {
    offs.push(size);
    if (o === null) { const b = streams[i]; put(enc(`${i + 1} 0 obj\n<< ${streamHead[i] || ''}/Length ${b.length} >>\nstream\n`)); put(b); put(enc('\nendstream\nendobj\n')); }   // i18n-ignore: PDF syntax
    else put(enc(`${i + 1} 0 obj\n${o}\nendobj\n`));
  });
  const xref = size;
  put(enc(`xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF\n`));
  const out = new Uint8Array(size);
  let p = 0;
  for (const b of parts) { out.set(b, p); p += b.length; }
  return out;
}
let cropIds = 0;
export function sheetSvg(s, { paper = 'tabloid' } = {}) {
  const [PW, PH] = PAPERS[paper] || PAPERS.tabloid;
  prepareSheetLogos([s]).catch(() => {});   // the preview is on screen before a PDF is asked for: have the logos ready for it
  const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const Y = (y) => coord(PH - y), X = coord;
  const grey = (g) => { const v = Math.round((g || 0) * 255); return 'rgb(' + v + ',' + v + ',' + v + ')'; };
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${PW} ${PH}" width="${PW}mm" height="${PH}mm"><rect width="${PW}" height="${PH}" fill="#fff"/>`];
  for (const it of s.items) {
    if (it.t === 'clip') {
      const [x0, y0, x1, y1] = it.rect, id = 'cc-crop-' + (cropIds++);   // MW.1507: one count for the page: several sheets' previews share one document
      const shape = it.poly ? `<polygon points="${it.poly.map((q) => X(q[0]) + ',' + Y(q[1])).join(' ')}"/>` : `<rect x="${X(x0)}" y="${Y(y1)}" width="${(x1 - x0).toFixed(2)}" height="${(y1 - y0).toFixed(2)}"/>`;   // MW.669: a turned crop
      out.push(`<clipPath id="${id}">${shape}</clipPath><g clip-path="url(#${id})">`); continue;
    }
    if (it.t === 'unclip') { out.push('</g>'); continue; }
    if (it.t === 'image') { const m = it.m, f = [m[0], -m[1], m[2], -m[3], m[4], PH - m[5]].map(coord).join(' '); out.push(it.href ? `<image href="${it.href}" width="${it.w}" height="${it.h}" opacity="${it.opacity ?? 1}" transform="matrix(${f})"/>` : `<rect width="${it.w}" height="${it.h}" fill="none" stroke="#888" stroke-width="${coord(1 / Math.max(1e-6, Math.abs(m[0])))}" transform="matrix(${f})"/>`); continue; }
    if (it.t === 'fill') out.push(`<path fill-rule="evenodd" fill="${it.color || grey(it.g)}" d="${it.polys.map((p) => 'M' + p.map((q) => X(q[0]) + ',' + Y(q[1])).join('L') + 'Z').join('')}"/>`);
    else if (it.t === 'line') out.push(`<polyline fill="none" stroke="${it.color || grey(it.g)}" stroke-width="${it.w}" stroke-linecap="round" stroke-linejoin="round"${it.dash ? ' stroke-dasharray="' + it.dash.join(' ') + '"' : ''} points="${it.pts.map((q) => X(q[0]) + ',' + Y(q[1])).join(' ')}"/>`);
    else if (it.t === 'text') {
      const anchor = it.align === 'left' ? 'start' : it.align === 'right' ? 'end' : 'middle', rot = -(it.rot || 0) * 180 / Math.PI;
      out.push(`<text x="${X(it.x)}" y="${Y(it.y)}" font-family="Helvetica, Arial, sans-serif" font-size="${(it.size / PT).toFixed(2)}" font-weight="${it.bold ? 700 : 400}" fill="${it.color || grey(it.g)}" text-anchor="${anchor}"${rot ? ` transform="rotate(${rot.toFixed(2)} ${X(it.x)} ${Y(it.y)})"` : ''}>${esc(it.s)}</text>`);
    }
  }
  out.push('</svg>');
  return out.join('');
}

/** MW.1290: a plan-like view alone, drawn as a sheet draws it (at its own scale), for a small picture of it. '' when nothing is drawn. */
export function viewPreviewSvg(scene) {
  const bb = boundsOfScene(scene);
  if (!bb) return '';
  const k = 1 / (scene.scale > 0 ? scene.scale : 10), w = (bb.x1 - bb.x0) * k, h = (bb.y1 - bb.y0) * k, PH = PAPERS.tabloid[1];
  const svg = sheetSvg({ items: planItems(scene, at(k, -bb.x0 * k, -bb.y0 * k), k, { noNorth: true }) });
  const box = `viewBox="0 ${(PH - h).toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)}"`;
  return svg.replace(/viewBox="[^"]*" width="[^"]*" height="[^"]*"><rect [^>]*\/>/, box + '>');
}

// ------------------------------------------------------------------------------------------------------- section lines
/** MW.491: a jogged line keeps its points as one extra text property (mm); the ends AX..BY stay the first and last point, so an older build reads the line as its first and last point. A bad or out-of-step text is ignored (the plain line). */
function jogPoints(ps) {
  const pts = ps.Points ? pointsFromText(String(ps.Points)) : null;
  return pts && pts.length > 2 ? { points: pts } : {};
}
export function readSectionLines(w) {
  const out = [];
  let list = [];
  try { list = ids(w.api, w.mid, 'IFCANNOTATION'); } catch (e) { return out; }
  const so = w.storeyOf();
  for (const id of list) {
    const ps = w.readPset(id, SECTION_PSET);
    if (!ps) continue;
    const l = w.api.GetLine(w.mid, id, false);
    out.push({ id, guid: val(l.GlobalId), storey: so.get(id) ?? null, level: ps.Level || '', name: ps.Name || 'A', a: [Number(ps.AX) * w.unitMm, Number(ps.AY) * w.unitMm], b: [Number(ps.BX) * w.unitMm, Number(ps.BY) * w.unitMm], look: ps.Look === 'right' ? 'right' : 'left', depth: Number(ps.Depth || 0) * w.unitMm, kind: ps.Kind === 'elevation' ? 'elevation' : 'section', ...jogPoints(ps), ...(ps.Hidden && !/^(false|\.?f\.?)$/i.test(String(ps.Hidden)) ? { hidden: true } : {}) });
  }
  return out;
}
/** The plane of a section line: o, the way it looks (unit, horizontal, plan of its level). */
export function sectionDir(sl) {
  const q = sl.points ? sl.points[1] : sl.b;   // MW.491: a jogged line looks along its first piece
  const d = [q[0] - sl.a[0], q[1] - sl.a[1]], L = Math.hypot(...d) || 1, u = [d[0] / L, d[1] / L];
  return { o: sl.a, dir: sl.look === 'right' ? [u[1], -u[0]] : [-u[1], u[0]], u };
}
/** What a section line or an elevation marker is called: "Section A", "Elevation 1". */
export const sectionTitle = (sl) => tr(sl?.kind === 'elevation' ? 'res.elv.name' : 'res.sec.name', { name: sl?.name || '' });
/** An elevation marker's point and the way it looks (unit), from its record. */
export function elevationMarkerOf(sl) {
  return { at: [(sl.a[0] + sl.b[0]) / 2, (sl.a[1] + sl.b[1]) / 2], dir: sectionDir(sl).dir };
}
export const ELEVATION_MARK = 500;   // half the length of the line an elevation marker is kept as (mm)
const op = (fn) => (ed) => new ModelWriter(ed.W, ed.api, ed.mid).run(fn);
const fail = (key) => { throw Object.assign(new Error(key), { key }); };
export function placeSectionLine(spec) {
  let guid = spec.guid;   // Redo runs the op again: it keeps the GlobalId the first run made
  return op((w) => { const r = placeSectionLineIn(w, guid ? { ...spec, guid } : spec); guid = r.guid; return r; });
}
/** MW.1649: the same inside a larger step. spec.hidden: the line draws no mark in a plan (a view made for a sheet of chosen elements). */
export function placeSectionLineIn(w, spec) {
  const s = { look: 'left', depth: 0, kind: 'section', ...spec };
  const elev = s.kind === 'elevation';
    if (Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) < 100) fail('res.err.sectionshort');
    if (!s.guid) s.guid = val(w.guid());
    const storey = w.byGuid(s.level);
    if (!storey) fail('model.err.nolevel');
    if (!s.name && elev) { const have = new Set(readSectionLines(w).filter((x) => x.kind === 'elevation').map((x) => x.name)); let n = 1; while (have.has(String(n))) n++; s.name = String(n); }
    if (!s.name) { const have = new Set(readSectionLines(w).map((x) => x.name)); s.name = 'ABCDEFGHJKLMNPQRSTUVWXYZ'.split('').find((c) => !have.has(c)) || 'S'; }
    const st = w.api.GetLine(w.mid, storey, false);
    const nm = w.L(sectionTitle(s));
    const id = w.make('IFCANNOTATION', s.guid, w.ownerHistory(), nm, null, w.L(elev ? 'Elevation marker' : 'Section line'), w.H(w.placeAt(st.ObjectPlacement.value, 0, 0, 0, 0)), null, ...(/^IFC4X3/i.test(w.schema || '') ? ['USERDEFINED'] : []));   // i18n-ignore: IFC ObjectType (IFC4X3 adds PredefinedType)
    w.noteGuid(s.guid, id);
    w.contain(id, storey);
    w.upsertPset(id, SECTION_PSET, [['Level', 'IFCIDENTIFIER', s.level], ['Name', 'IFCLABEL', s.name], ['AX', 'IFCLENGTHMEASURE', round(w.u(s.a[0]))], ['AY', 'IFCLENGTHMEASURE', round(w.u(s.a[1]))], ['BX', 'IFCLENGTHMEASURE', round(w.u(s.b[0]))], ['BY', 'IFCLENGTHMEASURE', round(w.u(s.b[1]))], ['Look', 'IFCLABEL', s.look], ['Depth', 'IFCLENGTHMEASURE', round(w.u(s.depth))], ...(elev ? [['Kind', 'IFCLABEL', 'elevation']] : []), ...(!elev && s.points && normalizePoints(s.points)?.length > 2 ? [['Points', 'IFCTEXT', pointsToText(normalizePoints(s.points))]] : []), ...(s.hidden ? [['Hidden', 'IFCBOOLEAN', true]] : [])]);
    return { id, ids: [id], made: new Map([[s.guid, id]]), guid: s.guid };
}
/** An elevation marker at `at` looking towards `toward` (both in the level's plan, mm): the view is what is in front of it. */
export function placeElevationMarker(spec) {
  const d = [spec.toward[0] - spec.at[0], spec.toward[1] - spec.at[1]], L = Math.hypot(...d);
  if (!(L >= 100)) return op(() => fail('res.err.elevationshort'));
  const u = [d[1] / L, -d[0] / L];   // the marker's line runs across the way it looks; "left" of a → b is then that way
  const { at, toward, ...rest } = spec;
  return placeSectionLine({ ...rest, kind: 'elevation', look: 'left', a: [at[0] - u[0] * ELEVATION_MARK, at[1] - u[1] * ELEVATION_MARK], b: [at[0] + u[0] * ELEVATION_MARK, at[1] + u[1] * ELEVATION_MARK] });
}
export function changeSectionLine(guid, ch) {
  return op((w) => {
    const sl = readSectionLines(w).find((x) => x.guid === guid);
    if (!sl) fail('model.err.gone');
    const rows = [];
    if (ch.name && String(ch.name).trim()) { rows.push(['Name', 'IFCLABEL', String(ch.name).trim().slice(0, 8)]); const l = w.touch(sl.id); l.Name = w.L(sectionTitle({ kind: sl.kind, name: String(ch.name).trim().slice(0, 8) })); w.write(l); }
    if (ch.look === 'left' || ch.look === 'right') rows.push(['Look', 'IFCLABEL', ch.look]);
    if (Number.isFinite(ch.depth) && ch.depth >= 0) rows.push(['Depth', 'IFCLENGTHMEASURE', round(w.u(ch.depth))]);
    if (Array.isArray(ch.a)) rows.push(['AX', 'IFCLENGTHMEASURE', round(w.u(ch.a[0]))], ['AY', 'IFCLENGTHMEASURE', round(w.u(ch.a[1]))]);
    if (Array.isArray(ch.b)) rows.push(['BX', 'IFCLENGTHMEASURE', round(w.u(ch.b[0]))], ['BY', 'IFCLENGTHMEASURE', round(w.u(ch.b[1]))]);
    if ('points' in ch) {   // MW.491: null = a plain two-point line (the text is emptied); the ends follow the first and last point
      const np = ch.points ? normalizePoints(ch.points) : null;
      if (ch.points && !np) fail('res.err.sectionjog');
      rows.push(['Points', 'IFCTEXT', np && np.length > 2 ? pointsToText(np) : '']);
      if (np) { const f = np[0], l = np[np.length - 1]; rows.push(['AX', 'IFCLENGTHMEASURE', round(w.u(f[0]))], ['AY', 'IFCLENGTHMEASURE', round(w.u(f[1]))], ['BX', 'IFCLENGTHMEASURE', round(w.u(l[0]))], ['BY', 'IFCLENGTHMEASURE', round(w.u(l[1]))]); }
    }
    w.upsertPset(sl.id, SECTION_PSET, rows);
    return { id: sl.id, ids: [sl.id] };
  });
}
export function removeSectionLines(guids) {
  return op((w) => {
    const list = readSectionLines(w).filter((x) => guids.includes(x.guid));
    if (list.length) w.dropProduct(list.map((x) => x.id));
    removeDraftingInViews(w, new Set(list.map((x) => 'section:' + x.guid)));   // MW.689: the section's own drafting goes with it
    removeCalloutsOf(w, new Set(list.map((x) => 'section:' + x.guid)));   // MW.1486: and its callouts
    return { id: null, ids: [] };
  });
}

/** MW.572: the model-units box a placed view draws (the same one composeSheet maps onto its box on the sheet), for a picture's `region`. kind as in a sheet's views; src = input.plans[] / sections[] / … entry. null when it has none. */
export function viewBoxOf(kind, src) {
  const planLike = kind === 'plan' || kind === 'rcp' || kind === 'callout' || kind === 'drafting';
  return planLike && !src?.projected ? (src?.scene ? boundsOfScene(src.scene) : null) : src?.view?.bounds ? pad(src.view.bounds, src.view.crop ? 0 : 500) : null;
}

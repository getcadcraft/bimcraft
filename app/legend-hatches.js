/* SPDX-License-Identifier: Apache-2.0 */
/**
 * legend-hatches.js (MW.1609): what a fill or a hatch drawn on a sheet is, kept on the item as `lh`, and the swatch of it for the
 * sheet's legend, drawn by the same routine and at the same scale as the view draws it (hatchSegments, patSegments). No DOM.
 *   lh = { g: group (0 cut materials, 1 surface patterns, 2 drafting hatches, 3 insulation), key, name? | nameKey, color?, gray?,
 *          ink?, w?, pat?: { pattern, s } | { lines, s }, insul?: { width, ratio }, k: sheet mm per model mm }
 */
import { hatchSegments } from './drafting.js';
import { patSegments, patScale } from './hatch-patterns.js';
import { insulationLoops } from './drafting-path.js';

const HEX = /^#[0-9a-f]{6}$/i;
const SKETCH_SPACING = 2;   // SKETCH_BAND.spacing (wall-plan-graphics.js)

/** A wall layer drawn in a plan or a section at the view's ratio. */
export function layerMark(l, ratio, sketch) {
  if (!l || l.fill === 'none') return null;
  const scale = ratio || 50, hatched = !!l.hatch?.length, own = l.patternLines || null;
  const pat = !hatched ? null : sketch ? { pattern: 'diagonal', s: SKETCH_SPACING * scale / 75 } : own ? { lines: own, s: patScale(own, scale) } : { pattern: l.fill === 'crosshatch' ? 'cross' : 'diagonal', s: scale / 75 };
  const name = sketch ? '' : String(l.materialName || '');
  return { g: 0, key: ['mat', name, l.fill, l.color || '', l.fillColor || '', hatched ? 1 : 0, sketch ? 1 : 0].join('|'), name, nameKey: sketch ? 'fill.sketch' : 'fill.wall', color: l.color, ink: l.fillColor, w: 0.1, pat, k: 1 / scale };
}
const CUT_KEYS = [[/^ifcslab/i, 'fill.floor'], [/^ifcroof/i, 'fill.roof'], [/^ifc(footing|pile)/i, 'fill.footing'], [/^ifccolumn/i, 'fill.column'], [/^ifc(beam|member)/i, 'fill.beam'], [/geographic/i, 'fill.ground']];
/** A cut face that is not a wall with layers: a floor, a roof, a ground layer (its own hatch), another element. */
export function cutMark(c, gray, ratio = 50) {
  if (c.layer) {
    const own = c.layer.lines, hatch = own ? { lines: own, s: patScale(own, ratio) } : ['diagonal', 'crosshatch'].includes(c.layer.fill) ? { pattern: c.layer.fill === 'crosshatch' ? 'cross' : 'diagonal', s: ratio / 75 } : null;
    const name = String(c.layer.name || c.layer.materialName || '');
    return { g: 0, key: ['ground', name, c.layer.color || '', c.layer.fill || ''].join('|'), name, nameKey: 'fill.ground', color: c.layer.color, ink: '#595959', w: 0.13, pat: hatch, k: 1 / ratio };
  }
  const nameKey = CUT_KEYS.find(([re]) => re.test(c.cls || ''))?.[1] || 'fill.cut', name = String(c.mat || '');
  return { g: 0, key: ['cut', nameKey, name, gray].join('|'), name, nameKey, named: !!name, gray, k: 1 / ratio };
}
/** A drafting hatch region, a solid fill or an insulation line of a view. k = sheet mm per model mm. */
export function draftMark(d, color, k = 0) {
  if (d.insul) return { g: 3, key: 'insul', nameKey: 'fill.insulation', insul: d.insul, ink: color, w: d.pen?.w ? undefined : 0.25, k };
  if (d.kind !== 'hatch') return null;
  if (d.solid) return { g: 2, key: 'draft|solid|' + (color || ''), nameKey: 'fill.solid', gray: 0.6, color, k };
  const p = d.pat;
  if (!p) return null;
  return { g: 2, key: ['draft', p.name, color || ''].join('|'), name: p.lines ? String(p.name) : '', nameKey: p.lines ? 'fill.hatch' : 'fill.pat.' + p.name, ink: color, w: 0.13, pat: p.lines ? { lines: p.lines, s: p.scale } : { pattern: p.pattern, s: p.scale }, k };
}

/** How tall a swatch wants to be (mm): an insulation sample is as wide as its line is on the paper, within a limit. */
export const swatchHeight = (lh) => (lh.insul ? Math.min(12, Math.max(5, lh.insul.width * (lh.k || 0.02))) : 5);
/** The swatch of one mark inside box [x0, y0, x1, y1] (sheet mm) → sheet items. */
export function swatchItems(lh, [x0, y0, x1, y1]) {
  const box = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], out = [], ink = HEX.test(lh.ink || '') ? { color: lh.ink } : {};
  if (HEX.test(lh.color || '')) out.push({ t: 'fill', polys: [box], g: 0.6, color: lh.color });
  else if (Number.isFinite(lh.gray)) out.push({ t: 'fill', polys: [box], g: lh.gray });
  const k = lh.k > 0 ? lh.k : 0.02;
  if (lh.pat) {
    const outer = box.map(([x, y]) => [x / k, y / k]);
    const segs = lh.pat.lines ? patSegments(outer, [], lh.pat.lines, lh.pat.s) : hatchSegments(outer, [], lh.pat.pattern, lh.pat.s);
    for (let i = 0; i + 3 < segs.length; i += 4) out.push({ t: 'line', pts: [[segs[i] * k, segs[i + 1] * k], [segs[i + 2] * k, segs[i + 3] * k]], w: lh.w || 0.1, g: 0, ...ink });
  }
  if (lh.insul) {
    const cy = (y0 + y1) / 2, width = Math.min(lh.insul.width, (y1 - y0) / k);
    const pts = insulationLoops([[x0 / k, cy / k], [x1 / k, cy / k]], false, { width, ratio: lh.insul.ratio });
    if (pts.length > 1) out.push({ t: 'line', pts: pts.map(([x, y]) => [x * k, y * k]), w: lh.w || 0.25, g: 0, ...ink });
  }
  if (lh.zig) {   // a build-up detail's insulation (sheet-drawn.js): the same zigzag along the swatch
    const n = 10, pts = [];
    for (let i = 0; i <= n; i++) pts.push([x0 + (x1 - x0) * i / n, i % 2 ? y1 : y0]);
    out.push({ t: 'line', pts, w: 0.13, g: 0 });
  }
  out.push({ t: 'line', pts: [...box, box[0]], w: 0.2, g: 0 });
  return out;
}

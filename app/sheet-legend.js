/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sheet-legend.js: the symbol legend of a sheet (MW.222). It lists what the views placed on the sheet really draw — door and window
 * symbols, tags, section / elevation / callout / level / grid marks and the wall fills — each once, drawn at a fixed size beside its
 * name in a table. No DOM: node bin/test-bimcraft.mjs --ownnotes.
 *
 *   collectSymbols(sources) → [{ key, kind, shape?, name?, color?, fillColor?, fill? }]     sources = [{ scene }] or [{ view }]
 *       (a plan's scene, an elevation's or section's view); in the legend's fixed order, each once
 *   symbolLegend(entries, { x, y, width, words }) → { items, height, width }                y = the top; words(key) = the name
 *
 * What says what a symbol is: an opening's plan symbol carries `opening` ('door' | 'window'), a section or elevation mark `legend`,
 * a callout `callout`; a tag note carries `of` ('door' | 'window'); a wall layer carries its material's name.
 */
import { turnScene } from './plan-turn.js';   // MW.246
import { tagItems } from './comforts-views.js';
import { tagHead } from './tag-style.js';   // MW.748
import { fillTagFields } from './anno-symbols.js';

export const LEGEND_ORDER = ['door', 'window', 'tag-door', 'tag-window', 'tag-item', 'section', 'elevation', 'callout', 'level', 'grid', 'fill'];
export const MAX_FILLS = 12;
const SAMPLE_W = 18, ROW = 9, HEAD = 7, NAME_PT = 7, PT_MM = 25.4 / 72;

const inCrop = (pts, crop) => {
  if (!crop || !pts?.length) return true;
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  return Math.max(...xs) >= crop[0] && Math.min(...xs) <= crop[2] && Math.max(...ys) >= crop[1] && Math.min(...ys) <= crop[3];
};
export function collectSymbols(sources) {
  const found = new Map(), fills = new Map();
  const add = (kind, more = {}) => { if (!found.has(kind)) found.set(kind, { key: kind, kind, ...more }); };
  for (const src of sources || []) {
    const sc = turnScene(src?.scene), view = src?.view;   // MW.246: a view's crop is square to its page, so compare there
    if (sc) {
      for (const s of sc.symbols || []) {
        if (!inCrop(s.poly, sc.crop)) continue;
        if (s.opening === 'door' || s.opening === 'window') add(s.opening);
        if (s.legend === 'section' || s.legend === 'elevation') add(s.legend);
        if (s.callout) add('callout');
      }
      if ((sc.grids || []).some((g) => g.bubbles !== 'none')) add('grid');
      for (const w of sc.walls || []) {
        if (!inCrop(w.poly, sc.crop)) continue;
        if (!w.layers) { if ((w.pieces || [w.poly]).some((p) => p?.length)) fills.set('wall', { key: 'fill:wall', kind: 'fill' }); continue; }
        for (const l of w.layers) {
          if (l.fill === 'none' || !l.polys?.length) continue;
          const name = w.sketch ? '' : String(l.materialName || '');
          const k = w.sketch ? 'sketch' : [name, l.fill, l.color, l.fillColor].join('|');
          if (!fills.has(k)) fills.set(k, { key: 'fill:' + k, kind: 'fill', name, sketch: !!w.sketch, fill: l.fill, color: l.color, fillColor: l.fillColor });
        }
      }
    }
    if (view) {
      for (const n of view.notes || []) {
        if (n.t === 'level') add('level');
        else if (n.t === 'tag' || (n.t === 'vmark' && (n.of === 'door' || n.of === 'window') && n.shape !== 'none')) add(n.of === 'door' ? 'tag-door' : n.of === 'window' ? 'tag-window' : 'tag-item', { shape: n.shape });
      }
      if (view.bounds && (view.grids || []).some((g) => g.x >= view.bounds.x0 - 1 && g.x <= view.bounds.x1 + 1)) add('grid');
    }
  }
  return [...LEGEND_ORDER.filter((k) => found.has(k)).map((k) => found.get(k)), ...[...fills.values()].slice(0, MAX_FILLS)];
}

const line = (pts, w = 0.25, more = {}) => ({ t: 'line', pts, w, g: 0, ...more });
const circle = (cx, cy, r, a0 = 0, a1 = Math.PI * 2) => { const pts = []; for (let i = 0; i <= 24; i++) { const a = a0 + (a1 - a0) * i / 24; pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } return pts; };
const letter = (s, x, y) => ({ t: 'text', s, x, y: y - 0.9, size: 6.5, bold: true });
const HEX = /^#[0-9a-f]{6}$/i;

/** The sample of one entry, in sheet mm, centred on (cx, cy), about 14 × 7 mm. */
function sample(e, cx, cy) {
  switch (e.kind) {
    case 'door': {
      const x0 = cx - 3, y0 = cy - 3;   // the jambs, the leaf and its swing
      return [line([[x0, y0 - 0.6], [x0, y0 + 0.6]]), line([[x0 + 6, y0 - 0.6], [x0 + 6, y0 + 0.6]]), line([[x0, y0], [x0, y0 + 6]]), line(circle(x0, y0, 6, 0, Math.PI / 2), 0.18)];
    }
    case 'window': return [line([[cx - 6, cy - 1.2], [cx - 6, cy + 1.2]]), line([[cx + 6, cy - 1.2], [cx + 6, cy + 1.2]]), line([[cx - 6, cy + 1.2], [cx + 6, cy + 1.2]]), line([[cx - 6, cy - 1.2], [cx + 6, cy - 1.2]]), line([[cx - 6, cy], [cx + 6, cy]], 0.18)];
    case 'tag-door': case 'tag-window': case 'tag-item': { const s = e.kind === 'tag-door' ? 'D1' : e.kind === 'tag-window' ? 'W1' : '1', head = e.kind === 'tag-item' ? null : tagHead(e.kind === 'tag-door' ? 'door' : 'window');   // MW.748
      return tagItems({ t: 'tag', x: 0, y: 0, s, shape: e.shape, ...(head ? { head: fillTagFields(head, { Mark: s }) } : {}) }, () => [cx, cy]); }   // i18n-ignore: sample marks
    case 'section': return [line([[cx - 7, cy - 1.5], [cx + 7, cy - 1.5]], 0.35), ...[cx - 7, cx + 7].flatMap((x) => [line([[x, cy - 1.5], [x, cy + 2.5]], 0.35), line([[x - 0.9, cy + 1.2], [x, cy + 2.5], [x + 0.9, cy + 1.2]], 0.35)]), letter('A', cx, cy + 1)];
    case 'elevation': return [line(circle(cx - 1, cy, 2.6)), line([[cx + 0.7, cy + 2], [cx + 5, cy], [cx + 0.7, cy - 2]]), letter('1', cx - 1, cy)];
    case 'callout': return [line([[cx - 7, cy - 3], [cx + 1, cy - 3], [cx + 1, cy + 2], [cx - 7, cy + 2], [cx - 7, cy - 3]], 0.25, { dash: [1.2, 0.8] }), line([[cx + 1, cy], [cx + 3.4, cy]]), line(circle(cx + 6, cy, 2.6))];
    case 'level': return [line([[cx - 7, cy - 1], [cx + 5, cy - 1]], 0.13, { dash: [4, 0.8, 0.6, 0.8] }), { t: 'fill', polys: [[[cx + 5, cy - 1], [cx + 3.8, cy + 0.8], [cx + 6.2, cy + 0.8]]], g: 0 }];
    case 'grid': return [line([[cx - 7, cy], [cx + 1, cy]], 0.13, { dash: [5, 1, 0.6, 1] }), line(circle(cx + 4, cy, 3)), letter('A', cx + 4, cy)];
    case 'fill': {
      const box = [[cx - 7, cy - 2.5], [cx + 7, cy - 2.5], [cx + 7, cy + 2.5], [cx - 7, cy + 2.5]];
      const out = [e.key === 'fill:wall' ? { t: 'fill', polys: [box], g: 0.55 } : { t: 'fill', polys: [box], g: 1, ...(HEX.test(e.color || '') ? { color: e.color } : {}) }];
      const hatch = e.sketch || e.fill === 'diagonal' || e.fill === 'crosshatch';
      const color = HEX.test(e.fillColor || '') ? { color: e.fillColor } : {};
      if (hatch) for (let x = cx - 7; x < cx + 7 - 1e-9; x += 2) {
        const w = Math.min(5, cx + 7 - x);
        out.push(line([[x, cy - 2.5], [x + w, cy - 2.5 + w]], 0.1, color));
        if (e.fill === 'crosshatch') out.push(line([[x, cy + 2.5], [x + w, cy + 2.5 - w]], 0.1, color));
      }
      out.push(line([...box, box[0]], 0.25));
      return out;
    }
    default: return [];
  }
}

export function symbolLegend(entries, { x = 0, y = 0, width = 66, words = (k) => k, measure } = {}) {
  if (!entries?.length) return { items: [], height: 0, width };
  const est = measure || ((s, size) => String(s).length * size * PT_MM * 0.52);
  const room = width - SAMPLE_W - 3;
  const items = [{ t: 'text', s: words('title'), x, y: y - 3.5, size: NAME_PT + 1.5, align: 'left', bold: true }];
  let yy = y - HEAD;
  const rule = (at, w = 0.1, g = 0.5) => items.push({ t: 'line', pts: [[x, at], [x + width, at]], w, g });
  const top = yy;
  rule(yy, 0.35, 0);
  for (const e of entries) {
    const name = e.kind === 'fill' ? e.name || words(e.sketch ? 'fill.sketch' : 'fill.wall') : words(e.kind);
    const words2 = String(name).replace(/[\u0000-\u001f\u007f]/g, ' ').split(' ');
    const lines = [''];
    for (const word of words2) {
      const cur = lines[lines.length - 1], joined = cur ? cur + ' ' + word : word;
      if (!cur || est(joined, NAME_PT) <= room) lines[lines.length - 1] = joined; else lines.push(word);
    }
    const h = Math.max(ROW, lines.length * 3.4 + 2), mid = yy - h / 2;
    for (const it of sample(e, x + SAMPLE_W / 2, mid)) items.push(it);
    lines.forEach((s, i) => items.push({ t: 'text', s, x: x + SAMPLE_W + 2, y: mid - 0.9 + ((lines.length - 1) / 2 - i) * 3.4, size: NAME_PT, align: 'left' }));
    yy -= h;
    rule(yy);
  }
  rule(yy, 0.35, 0);
  for (const at of [x, x + SAMPLE_W, x + width]) items.push({ t: 'line', pts: [[at, top], [at, yy]], w: 0.25, g: 0 });
  return { items, height: y - yy, width };
}

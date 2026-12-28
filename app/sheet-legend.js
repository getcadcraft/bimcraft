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
import { LINE_ORDER } from './line-kinds.js';   // MW.1609
import { swatchItems, swatchHeight } from './legend-hatches.js';   // MW.1609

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

// ------------------------------------------------------------------------------------------------ MW.1609: lines and hatches
/**
 * The line styles and the fills of drawn sheet items: every item the views pushed carries `lk` (line kind) or `lh` (what a fill or a
 * hatch is). → { lines: [{ kind, w, g, dash, color }] in the table's order, each style once; hatches: [lh] in groups (cut materials,
 * surface patterns, drafting hatches, insulation), each once, in the order first drawn }.
 */
export function collectDrawn(items) {
  const lines = new Map(), hatches = new Map();
  for (const it of items || []) {
    if (it.lh && !hatches.has(it.lh.key)) hatches.set(it.lh.key, it.lh);
    if (it.t !== 'line' || !it.lk) continue;
    const shaded = it.lk === 'beyond' || it.lk === 'pale';   // a depth cue draws these in many greys: one entry, the darkest
    const key = [it.lk, it.w, (it.dash || []).join(','), shaded ? '' : it.color || ''].join('|');
    const had = lines.get(key);
    if (!had) lines.set(key, { kind: it.lk, w: it.w, g: it.g || 0, dash: it.dash, color: it.color });
    else if ((it.g || 0) < had.g) { had.g = it.g || 0; had.color = it.color; }
  }
  const rank = (k) => { const i = LINE_ORDER.indexOf(k); return i < 0 ? LINE_ORDER.length : i; };
  return { lines: [...lines.values()].sort((a, b) => rank(a.kind) - rank(b.kind) || b.w - a.w), hatches: [...hatches.values()].sort((a, b) => a.g - b.g) };
}
const widthText = (w) => String(Math.round(w * 100) / 100) + ' mm';   // i18n-ignore: a unit
/**
 * The legend with its sections (Symbols, Lines, Hatches), in columns. entries = collectSymbols(); drawn = collectDrawn(). The list
 * wraps into further columns when it is taller than the room down to `floor`: to the left when it stands in the right half of the
 * paper (dir -1), else to the right. `columns` > 0 fixes the number of columns. → { items, height, width, x0, columns }
 */
export function sectionLegend(entries, drawn, { x = 0, y = 0, width = 66, words = (k) => k, measure, floor = 32, columns = 0, dir = -1, right = Infinity, lines = true, fills = true } = {}) {
  const est = measure || ((s, size) => String(s).length * size * PT_MM * 0.52);
  const room = width - SAMPLE_W - 3;
  const wrap = (name) => {
    const out = [''];
    for (const word of String(name).replace(/[\u0000-\u001f\u007f]/g, ' ').split(' ')) {
      const cur = out[out.length - 1], joined = cur ? cur + ' ' + word : word;
      if (!cur || est(joined, NAME_PT) <= room) out[out.length - 1] = joined; else out.push(word);
    }
    return out;
  };
  const row = (name, sampleH, draw) => { const t = wrap(name); return { text: t, h: Math.max(ROW, t.length * 3.4 + 2, sampleH + 3), draw }; };
  const sections = [];
  const symbols = (entries || []).filter((e) => !(fills && e.kind === 'fill'));
  if (symbols.length) sections.push({ title: words('sec.symbols'), rows: symbols.map((e) => row(e.kind === 'fill' ? e.name || words(e.sketch ? 'fill.sketch' : 'fill.wall') : words(e.kind), 6, (cx, cy) => sample(e, cx, cy))) });
  if (lines && drawn?.lines?.length) sections.push({ title: words('sec.lines'), rows: drawn.lines.map((l) => row(words('line.' + l.kind) + ', ' + widthText(l.w), 2, (cx, cy) => [{ t: 'line', pts: [[cx - 7, cy], [cx + 7, cy]], w: l.w, g: l.g, ...(l.dash ? { dash: l.dash } : {}), ...(l.color ? { color: l.color } : {}), lk: l.kind }])) });
  if (fills && drawn?.hatches?.length) sections.push({ title: words('sec.hatches'), rows: drawn.hatches.map((h) => {
    const name = h.name ? (h.named ? words(h.nameKey) + ': ' + h.name : h.name) : words(h.nameKey), sh = swatchHeight(h);
    return row(name, sh, (cx, cy) => swatchItems(h, [cx - 7, cy - sh / 2, cx + 7, cy + sh / 2]));
  }) });
  if (!sections.length) return { items: [], height: 0, width, x0: x, columns: 0 };
  const top = y, avail = Math.max(30, top - floor);
  const total = sections.reduce((a, s) => a + HEAD + s.rows.reduce((b, r) => b + r.h, 0), 0);
  const tallest = Math.max(...sections.flatMap((s) => s.rows.map((r) => r.h))) + HEAD;
  const pack = (limit) => {
    const cols = [[]];
    let used = 0;
    for (const sec of sections) {
      sec.rows.forEach((r, i) => {
        let head = i === 0;
        if (used && used + r.h + (head ? HEAD : 0) > limit + 1e-6) { cols.push([]); used = 0; head = true; }
        else if (!used) head = true;
        if (head) { cols[cols.length - 1].push({ head: sec.title, h: HEAD }); used += HEAD; }
        cols[cols.length - 1].push(r); used += r.h;
      });
    }
    return cols;
  };
  let cols;
  if (columns > 0) {   // a number of columns of your own: the lowest height that fits them
    let limit = Math.max(tallest, total / columns);
    cols = pack(limit);
    for (let i = 0; cols.length > columns && i < 2000; i++) { limit += 3; cols = pack(limit); }
  } else cols = pack(avail);
  const GAP = 4, n = cols.length, all = n * width + (n - 1) * GAP, x0 = dir < 0 ? x - (n - 1) * (width + GAP) : Math.max(10, Math.min(x, right - all));
  const items = [];
  let height = 0;
  cols.forEach((col, c) => {
    const cx = x0 + c * (width + GAP);
    const rule = (at, w = 0.1, g = 0.5) => items.push({ t: 'line', pts: [[cx, at], [cx + width, at]], w, g });
    let yy = top, from = null;
    const close = () => { if (from === null) return; rule(yy, 0.35, 0); for (const at of [cx, cx + SAMPLE_W, cx + width]) items.push({ t: 'line', pts: [[at, from], [at, yy]], w: 0.25, g: 0 }); from = null; };
    for (const r of col) {
      if (r.head !== undefined) {
        close();
        items.push({ t: 'text', s: r.head, x: cx, y: yy - 5, size: NAME_PT + 1.5, align: 'left', bold: true });
        yy -= HEAD; rule(yy, 0.35, 0); from = yy;
        continue;
      }
      const mid = yy - r.h / 2;
      for (const it of r.draw(cx + SAMPLE_W / 2, mid)) items.push(it);
      r.text.forEach((s, i) => items.push({ t: 'text', s, x: cx + SAMPLE_W + 2, y: mid - 0.9 + ((r.text.length - 1) / 2 - i) * 3.4, size: NAME_PT, align: 'left' }));
      yy -= r.h;
      rule(yy);
    }
    close();
    height = Math.max(height, top - yy);
  });
  return { items, height, width: n * width + (n - 1) * GAP, x0, columns: n };
}

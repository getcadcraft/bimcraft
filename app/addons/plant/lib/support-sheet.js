/* SPDX-License-Identifier: Apache-2.0 */
/**
 * support-sheet.js — pipe support drawings and the support schedule (0.13 FX.746, P7). DOM-free (tested in Node). One sheet per support MARK
 * (same type, parameters, steel and pipe size share a mark: supports.js marksFor): a front view (across the pipe) and a side view (along it),
 * the overall sizes, the parts with their welds and bolts, the count and a title block. Drawn as iso.js entities, so the SVG and the DXF come
 * out of the same writers the isometric uses (toSvg, toDxf). Generic bodies: no maker's dimensions, said on the sheet.
 *
 *   sheetsOf(supports, { runs: Map(guid → { tag, od, size }), project, date, steel: Map(gid → name) }) → [{ mark, type, count, entities, paper, svg, dxf }]
 *   scheduleCsv(supports, { runs, steel }) → CSV text (mark, type, run, s, steel, pipe, reactions in kN)
 */
import { t, csv } from './core.js';
import { toSvg, toDxf } from './iso.js';
import { bodyOf, partsOf } from './supports.js';

const PAPER = { w: 297, h: 210 };
const fmt = (n) => String(Math.round(n));
const kN = (n) => Math.round(n / 10) / 100;

function view(E, boxes, od, axes, ox, oy, scale, label) {
  // axes: 'yz' front (across the pipe), 'xz' side (along it); ox, oy = where the pipe axis lands on the sheet (mm)
  const [a, b] = axes === 'yz' ? [1, 2] : [0, 2];
  const px = (v) => ox + v * scale, py = (v) => oy + v * scale;
  let lo = Infinity, hi = -Infinity;
  for (const bx of boxes) { lo = Math.min(lo, bx[a]); hi = Math.max(hi, bx[a + 3]); }
  for (const bx of boxes) E.push({ type: 'poly', pts: [[bx[a], bx[b]], [bx[a + 3], bx[b]], [bx[a + 3], bx[b + 3]], [bx[a], bx[b + 3]]].map(([u, v]) => ({ x: px(u), y: py(v) })), closed: true, role: 'pipe' });
  const R = od / 2;
  if (axes === 'yz') E.push({ type: 'circle', cx: px(0), cy: py(0), r: R * scale, role: 'symbol' });
  else { E.push({ type: 'line', x1: px(lo - 40), y1: py(R), x2: px(hi + 40), y2: py(R), role: 'symbol' }, { type: 'line', x1: px(lo - 40), y1: py(-R), x2: px(hi + 40), y2: py(-R), role: 'symbol' }); }
  E.push({ type: 'text', x: px((lo + hi) / 2), y: py(Math.min(...boxes.map((q) => q[b]), -R)) - 9, h: 3.5, ha: 'center', s: label, role: 'text' });
  return { lo, hi };
}

/** One sheet's entities. group = the supports sharing a mark. */
function sheet(group, { runs, project, date, steel }) {
  const s0 = group[0], run = runs.get(s0.run) || {}, od = run.od || 100, E = [];
  const body = bodyOf(s0, { od }), boxes = body.boxes;
  const xs = boxes.flatMap((q) => [q[0], q[3]]), ys = boxes.flatMap((q) => [q[1], q[4]]), zs = boxes.flatMap((q) => [q[2], q[5]]);
  const W = Math.max(...ys, od / 2) - Math.min(...ys, -od / 2), Ln = Math.max(...xs) - Math.min(...xs), H = Math.max(...zs, od / 2) - Math.min(...zs, -od / 2);
  const scale = Math.min(80 / Math.max(W, 1), 70 / Math.max(H, 1), 80 / Math.max(Ln, 1), 0.2);
  E.push({ type: 'poly', pts: [[5, 5], [PAPER.w - 5, 5], [PAPER.w - 5, PAPER.h - 5], [5, PAPER.h - 5]].map(([x, y]) => ({ x, y })), closed: true, role: 'frame' });
  const zmin = Math.min(...zs, -od / 2);
  const oy = 120 - zmin * scale * 0.5 - (H * scale) / 2 + 20;
  view(E, boxes, od, 'yz', 70, oy, scale, t('sup.sheet.front'));
  view(E, boxes, od, 'xz', 200, oy, scale, t('sup.sheet.side'));
  const txt = (x, y, s, h = 3, ha = 'left', role = 'text') => E.push({ type: 'text', x, y, h, ha, s, role });
  txt(PAPER.w / 2, PAPER.h - 15, t('sup.sheet.title', { mark: s0.mark, type: t('sup.type.' + s0.type) }), 6, 'center');
  txt(15, PAPER.h - 25, t('sup.sheet.sizes', { w: fmt(W), l: fmt(Ln), h: fmt(H), od: fmt(od) }), 3.2);
  txt(15, PAPER.h - 31, t('sup.sheet.count', { n: group.length }) + '   ' + t('sup.sheet.run', { run: run.tag || s0.run.slice(0, 6), size: run.size || '' }) + (s0.on ? '   ' + t('sup.sheet.on', { steel: (steel && steel.get(s0.on)) || s0.on.slice(0, 8) }) : ''), 3.2);
  // part list
  let y = 62;
  txt(15, y, t('sup.sheet.parts'), 3.6); y -= 6;
  for (const p of partsOf(s0, { od })) { txt(15, y, `${p.qty} x ${p.part}`, 3); txt(70, y, p.size, 3); if (p.note) txt(140, y, p.note, 2.8); y -= 5; }
  txt(15, 14, t('sup.sheet.generic'), 2.6); txt(15, 10, t('sup.sheet.engineer'), 2.6);
  txt(PAPER.w - 10, 14, [project, date].filter(Boolean).join('  '), 2.6, 'right');
  return { entities: E, paper: PAPER };
}

export function sheetsOf(supports, { runs = new Map(), project = '', date = '', steel = new Map() } = {}) {
  const by = new Map();
  for (const x of supports) { if (!x.mark) continue; if (!by.has(x.mark)) by.set(x.mark, []); by.get(x.mark).push(x); }
  return [...by.entries()].sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true })).map(([mark, group]) => {
    const sh = sheet(group, { runs, project, date, steel });
    return { mark, type: group[0].type, count: group.length, entities: sh.entities, paper: sh.paper, svg: toSvg(sh), dxf: toDxf(sh) };
  });
}

export function scheduleCsv(supports, o = {}) { return csv(scheduleRows(supports, o)); }
/** The same as rows (FX.894: the Excel workbook takes numbers as numbers). */
export function scheduleRows(supports, { runs = new Map(), steel = new Map() } = {}) {
  const head = ['mark', 'type', 'run', 's_mm', 'steel', 'pipe_size', 'weight_kN', 'thermal_kN', 'note'];
  const rows = supports.slice().sort((a, b) => (a.mark || '').localeCompare(b.mark || '', 'en', { numeric: true }) || a.run.localeCompare(b.run) || a.s - b.s).map((x) => {
    const r = runs.get(x.run) || {}, rx = x.reactions;
    return [x.mark, x.type, r.tag || x.run, Math.round(x.s), (x.on && (steel.get(x.on) || x.on)) || '', r.size || '',
      rx ? kN(Math.abs(rx.weight?.[2] || 0)) : '', rx ? kN(Math.hypot(rx.thermal?.[0] || 0, rx.thermal?.[1] || 0, rx.thermal?.[2] || 0)) : '', [x.orphan ? t('sup.csv.orphan') : '', rx && rx.lifted ? t('sup.csv.lifted') : ''].filter(Boolean).join('; ')];
  });
  return [head, ...rows];
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * elev-mark-items.js (MW.712): the size and the sheet drawing of one mark in an elevation or a section. No DOM. The view pane, the
 * sheets, the PDF, the DXF and the DWG all take a mark's box from here (comforts-views.js noteItems, type 'vmark').
 *   markPaper(text, shape) → { w, h, pt, mm }          paper mm of the mark's box; pt = the text size in points
 *   markItems(note, P)     → sheet items               note = { x, y (the mark), to: [x, y] (the element's point), s, shape, leader } in view mm
 */
import { annoPt, annoK } from './anno-scale-bim.js';
import { headItems } from './anno-heads.js';   // MW.748
import { tagHead } from './tag-style.js';
import { fillTagFields, geometryBounds } from './anno-symbols.js';

const PT_MM = 25.4 / 72, CHAR_W = 0.62;

export function markPaper(text, shape) {
  const pt = annoPt('tag'), mm = pt * PT_MM, tw = String(text).length * CHAR_W * mm;
  if (shape === 'circle') { const d = Math.max(tw + 0.8 * mm, 2.2 * mm); return { w: d, h: d, pt, mm }; }
  if (shape === 'hex') { const d = Math.max(tw + 1.2 * mm, 2.4 * mm); return { w: d, h: d * Math.sqrt(3) / 2, pt, mm }; }
  if (shape === 'box') return { w: tw + mm, h: 1.8 * mm, pt, mm };
  return { w: tw + 0.2 * mm, h: 1.2 * mm, pt, mm };
}

/** The outline of the shape round c (closed), or null for text only. */
export function markOutline(shape, c, w, h) {
  if (shape === 'box') return [[c[0] - w / 2, c[1] - h / 2], [c[0] + w / 2, c[1] - h / 2], [c[0] + w / 2, c[1] + h / 2], [c[0] - w / 2, c[1] + h / 2], [c[0] - w / 2, c[1] - h / 2]];
  const n = shape === 'circle' ? 24 : shape === 'hex' ? 6 : 0;
  if (!n) return null;
  return Array.from({ length: n + 1 }, (_, i) => { const a = i / n * Math.PI * 2; return [c[0] + w / 2 * Math.cos(a), c[1] + w / 2 * Math.sin(a)]; });
}

/** Where the leader starts (on the box's edge) and ends, or null when the element's point is under the mark. */
export function leaderLine(c, to, w, h) {
  const dx = to[0] - c[0], dy = to[1] - c[1], d = Math.hypot(dx, dy);
  if (!(d > 1e-9)) return null;
  const k = Math.min(w / 2 / Math.max(Math.abs(dx) / d, 1e-9), h / 2 / Math.max(Math.abs(dy) / d, 1e-9));
  if (d <= k * 1.15) return null;
  return [[c[0] + dx / d * k, c[1] + dy / d * k], to];
}

export function markItems(n, P) {
  const c = P([n.x, n.y]), m = markPaper(n.s, n.shape), out = [];
  // MW.748: a door or window tag head of your own stands in for the shape
  const head = n.of === 'door' || n.of === 'window' ? tagHead(n.of) : null;
  if (head) {
    const geom = fillTagFields(head, { ...(n.fields || {}), Label: n.s, Mark: n.fields?.Mark ?? n.s }), [x0, y0, x1, y1] = geometryBounds(geom);
    const to = n.leader && n.to ? leaderLine(c, P(n.to), x1 - x0, y1 - y0) : null;
    if (to) out.push({ t: 'line', pts: to, w: 0.18, g: 0 });
    out.push(...headItems(geom, c, [0, 1], {}, { centered: true }));
    return out;
  }
  const lead = n.leader && n.to ? leaderLine(c, P(n.to), m.w, m.h) : null;
  if (lead) {
    const [a, b] = lead, L = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], al = 1.6 * annoK('tag'), aw = 0.55 * annoK('tag');
    out.push({ t: 'line', pts: [a, b], w: 0.18, g: 0 });
    out.push({ t: 'fill', polys: [[b, [b[0] - u[0] * al - u[1] * aw, b[1] - u[1] * al + u[0] * aw], [b[0] - u[0] * al + u[1] * aw, b[1] - u[1] * al - u[0] * aw]]], g: 0 });
  }
  const ring = markOutline(n.shape, c, m.w, m.h);
  if (ring) out.push({ t: 'fill', polys: [ring], g: 1 }, { t: 'line', pts: ring, w: 0.18, g: 0 });
  out.push({ t: 'text', s: n.s, x: c[0], y: c[1] - 0.36 * m.mm, size: m.pt, bold: true });
  return out;
}

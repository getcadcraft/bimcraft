/* SPDX-License-Identifier: Apache-2.0 */
/**
 * res-roofcurved.js — the pure maths of three roof shapes (MW.367): a barrel (arched) roof over a rectangle, a mansard
 * profile (two slopes a side) and a glazed roof (panes between bars). No DOM, no IFC. Plan millimetres, angles in degrees.
 *
 *   barrelRoof(rect, { rise | radius, along, thickness, curves, eave }) → { radius, rise, span, length, halfAngle, arcLength, area,
 *     facets, facetArea, section: [[across, z]], underside(p) } | { error }
 *   mansardProfile({ lower, upper, breakHeight, half }) → { run1, run2, top, z(d) } | { error }   (d = inset from the eave)
 *   glazedPanes({ length, width, alongSpacing | alongCount, acrossSpacing | acrossCount, barWidth }) → { cols, rows, count, paneW, paneH, area, barArea } | { error }
 */
const D2R = Math.PI / 180;

export function isRectangle(poly) {
  if (!Array.isArray(poly) || poly.length !== 4) return false;
  for (let i = 0; i < 4; i++) {
    const a = poly[i], b = poly[(i + 1) % 4], c = poly[(i + 2) % 4];
    const d = (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]);
    if (Math.abs(d) > 1e-6 * Math.hypot(b[0] - a[0], b[1] - a[1]) * Math.hypot(c[0] - b[0], c[1] - b[1])) return false;
  }
  return true;
}

/** rect = { x0, y0, x1, y1 } or a four-point outline. along = 'x' | 'y' (the direction the barrel runs; default the long side). */
export function barrelRoof(rect, { rise, radius, along, thickness = 200, curves = 12, eave = 0 } = {}) {
  let r = rect;
  if (Array.isArray(rect)) { if (!isRectangle(rect)) return { error: 'res.err.barrelrect' }; const xs = rect.map((p) => p[0]), ys = rect.map((p) => p[1]); r = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }; }
  const W = r.x1 - r.x0, H = r.y1 - r.y0;
  if (!(W > 0 && H > 0)) return { error: 'res.err.barrelrect' };
  const dir = along || (W >= H ? 'x' : 'y');
  const span = dir === 'x' ? H : W, length = dir === 'x' ? W : H;
  let h = rise;
  if (!(h > 0) && radius > 0) { if (radius < span / 2 - 1e-6) return { error: 'res.err.barrelradius' }; h = radius - Math.sqrt(radius * radius - span * span / 4); }
  if (!(h > 0)) return { error: 'res.err.barrelrise' };
  if (h > span / 2 + 1e-6) return { error: 'res.err.barrelrise' };   // more than a half round would overhang the walls
  h = Math.min(h, span / 2);
  const R = (span * span / 4 + h * h) / (2 * h);
  const half = h >= span / 2 - 1e-9 ? Math.PI / 2 : Math.asin(span / (2 * R));
  const arcLength = 2 * R * half;
  const n = Math.max(2, Math.round(curves));
  const section = [];
  for (let i = 0; i <= n; i++) { const a = -half + (2 * half * i) / n; section.push([R * Math.sin(a), R * Math.cos(a) - (R - h)]); }
  let chord = 0;
  for (let i = 0; i < n; i++) chord += Math.hypot(section[i + 1][0] - section[i][0], section[i + 1][1] - section[i][1]);
  // MW.613: past each eave the arc goes on along its tangent for `eave` (mm along the tangent); a half round has a vertical tangent: no run out
  const ev = half < Math.PI / 2 - 1e-6 && eave > 0 ? eave : 0, ex = ev * Math.cos(half), zEdge = R * Math.cos(half) - (R - h);
  const cx = dir === 'x' ? (r.y0 + r.y1) / 2 : (r.x0 + r.x1) / 2;
  const underside = (p) => {
    const a = dir === 'x' ? p[1] : p[0], l = dir === 'x' ? p[0] : p[1], lo = dir === 'x' ? r.x0 : r.y0, hi = dir === 'x' ? r.x1 : r.y1;
    const c = a - cx;
    if (l < lo - 1e-6 || l > hi + 1e-6 || Math.abs(c) > span / 2 + ex + 1e-6) return null;
    if (Math.abs(c) > span / 2) return zEdge - (Math.abs(c) - span / 2) * Math.tan(half);   // the eave overhang: the arc goes on along its tangent
    return Math.sqrt(Math.max(0, R * R - c * c)) - (R - h);
  };
  return { eave: ev, eaveRun: ex, eaveDrop: ev * Math.sin(half), zEdge, radius: R, rise: h, span, length, along: dir, halfAngle: half / D2R, arcLength, area: arcLength * length, facets: n, facetArea: chord * length, thickness, section, underside };
}

/** Two slopes a side. half = the horizontal distance from the eave to the ridge line (half the span). */
export function mansardProfile({ lower, upper, breakHeight, half }) {
  if (!(lower > 1 && lower < 89.5) || !(upper > 1 && upper < 89.5)) return { error: 'model.err.pitch' };
  if (!(upper < lower)) return { error: 'res.err.mansardpitch' };
  const run1 = breakHeight / Math.tan(lower * D2R);
  if (!(breakHeight > 0) || !(run1 < half)) return { error: 'res.err.mansardbreak' };
  const run2 = half - run1, top = breakHeight + run2 * Math.tan(upper * D2R);
  const z = (d) => (d <= 0 ? 0 : d <= run1 ? d * Math.tan(lower * D2R) : Math.min(top, breakHeight + (d - run1) * Math.tan(upper * D2R)));
  return { run1, run2, top, lowerSlope: breakHeight / Math.sin(lower * D2R), upperSlope: run2 / Math.cos(upper * D2R), z };
}

/** Bars along the length (cols) and across the width (rows), by spacing (centre to centre) or by count of panes. */
export function glazedPanes({ length, width, alongSpacing, alongCount, acrossSpacing, acrossCount, barWidth = 50 }) {
  if (!(length > 0 && width > 0) || !(barWidth >= 0)) return { error: 'res.err.glazed' };
  const split = (total, spacing, count) => {
    const n = count > 0 ? Math.round(count) : spacing > 0 ? Math.max(1, Math.ceil(total / spacing - 1e-9)) : 0;
    if (!n) return null;
    const w = (total - (n - 1) * barWidth) / n;
    return w > 0 ? { n, w } : null;
  };
  const a = split(length, alongSpacing, alongCount), c = split(width, acrossSpacing, acrossCount);
  if (!a || !c) return { error: 'res.err.glazed' };
  return { cols: a.n, rows: c.n, count: a.n * c.n, paneW: a.w, paneH: c.w, area: a.n * c.n * a.w * c.w, barArea: length * width - a.n * c.n * a.w * c.w };
}

// ------------------------------------------------------------------------------------------ glazing on pitched planes (MW.613)
/** The glazing setting of a pitched roof (CadCraft_Roof.Glazing, JSON): { edges: 'all' | [outline edge indexes], along, across, barW, barD } (mm; spacing centre to centre) | null (none). */
export function cleanGlazing(raw) {
  let s = raw;
  if (typeof s === 'string') { try { s = JSON.parse(s); } catch { return null; } }
  if (!s || typeof s !== 'object' || s.on === false) return null;
  const num = (v, lo, hi, d) => { const x = Number(v); return Number.isFinite(x) && v !== '' && v !== null && x >= lo && x <= hi ? x : d; };
  const edges = Array.isArray(s.edges) ? [...new Set(s.edges.map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n < 1000))] : 'all';
  if (Array.isArray(edges) && !edges.length) return null;
  return { edges, along: num(s.along, 200, 5000, 600), across: num(s.across, 200, 5000, 600), barW: num(s.barW, 10, 200, 50), barD: num(s.barD, 20, 300, 80) };
}
export const glazingText = (g) => (g ? JSON.stringify([g.edges, g.along, g.across, g.barW, g.barD]) : '');

function clipRect(poly, x0, y0, x1, y1) {   // Sutherland–Hodgman against an axis-aligned rectangle
  const cut = (pts, inside, hit) => {
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length], ia = inside(a), ib = inside(b);
      if (ia) out.push(a);
      if (ia !== ib) out.push(hit(a, b));
    }
    return out;
  };
  let p = poly;
  const at = (a, b, k, v) => { const t = (v - a[k]) / (b[k] - a[k]); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
  p = cut(p, (q) => q[0] >= x0, (a, b) => at(a, b, 0, x0)); if (p.length < 3) return [];
  p = cut(p, (q) => q[0] <= x1, (a, b) => at(a, b, 0, x1)); if (p.length < 3) return [];
  p = cut(p, (q) => q[1] >= y0, (a, b) => at(a, b, 1, y0)); if (p.length < 3) return [];
  p = cut(p, (q) => q[1] <= y1, (a, b) => at(a, b, 1, y1));
  return p.length < 3 ? [] : p;
}
const area2 = (P) => { let a = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; a += p[0] * q[1] - p[1] * q[0]; } return Math.abs(a / 2); };

/**
 * Panes and bars over one roof plane. prof = the plane's outline in (along the eave, up the slope) millimetres. A grid of panes
 * (alongSpacing / acrossSpacing as glazedPanes) over the outline's bounding box, each cut to the outline; bars are the gaps between.
 * → { panes: [poly], bars: [poly], cols, rows, paneW, paneH, paneArea, barArea } | { error }
 */
export function glazePlane(prof, { along, across, barW = 50 }) {
  const xs = prof.map((p) => p[0]), ys = prof.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const g = glazedPanes({ length: x1 - x0, width: y1 - y0, alongSpacing: along, acrossSpacing: across, barWidth: barW });
  if (g.error) return g;
  if (g.count > 400) return { error: 'res.err.glazedmany' };
  const panes = [], bars = [];
  for (let i = 0; i < g.cols; i++) for (let j = 0; j < g.rows; j++) {
    const a = x0 + i * (g.paneW + barW), b = y0 + j * (g.paneH + barW);
    const c = clipRect(prof, a, b, a + g.paneW, b + g.paneH);
    if (c.length && area2(c) > 2500) panes.push(c);
  }
  for (let i = 1; i < g.cols; i++) { const a = x0 + i * (g.paneW + barW) - barW; const c = clipRect(prof, a, y0, a + barW, y1); if (c.length && area2(c) > 100) bars.push(c); }
  for (let j = 1; j < g.rows; j++) { const b = y0 + j * (g.paneH + barW) - barW; const c = clipRect(prof, x0, b, x1, b + barW); if (c.length && area2(c) > 100) bars.push(c); }
  const paneArea = panes.reduce((s, p) => s + area2(p), 0), barArea = bars.reduce((s, p) => s + area2(p), 0);
  return { panes, bars, cols: g.cols, rows: g.rows, paneW: g.paneW, paneH: g.paneH, paneArea, barArea };
}

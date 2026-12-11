/* SPDX-License-Identifier: Apache-2.0 */
/**
 * res-roofcurved.js — the pure maths of three roof shapes (MW.367): a barrel (arched) roof over a rectangle, a mansard
 * profile (two slopes a side) and a glazed roof (panes between bars). No DOM, no IFC. Plan millimetres, angles in degrees.
 *
 *   barrelRoof(rect, { rise | radius, along, thickness, curves }) → { radius, rise, span, length, halfAngle, arcLength, area,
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
export function barrelRoof(rect, { rise, radius, along, thickness = 200, curves = 12 } = {}) {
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
  const cx = dir === 'x' ? (r.y0 + r.y1) / 2 : (r.x0 + r.x1) / 2;
  const underside = (p) => {
    const a = dir === 'x' ? p[1] : p[0], l = dir === 'x' ? p[0] : p[1], lo = dir === 'x' ? r.x0 : r.y0, hi = dir === 'x' ? r.x1 : r.y1;
    const c = a - cx;
    if (l < lo - 1e-6 || l > hi + 1e-6 || Math.abs(c) > span / 2 + 1e-6) return null;
    return Math.sqrt(Math.max(0, R * R - c * c)) - (R - h);
  };
  return { radius: R, rise: h, span, length, along: dir, halfAngle: half / D2R, arcLength, area: arcLength * length, facets: n, facetArea: chord * length, thickness, section, underside };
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

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cad-clip.js — entities of a DWG / DXF model cut to a rectangle (MW.656: a dependent view is its parent's drawing cut to its own
 * crop, so the CAD file carries that part only). Lines, polylines, arcs and circles are cut at the edge; fills are cut as areas;
 * text and dimensions stay when they stand inside. No DOM: tools/bimcraft-test/scope-boxes-test.mjs runs it in Node.
 */
const EPS = 1e-6;

/** The part of a → b inside rect [x0, y0, x1, y1], or null. */
function cutLine(a, b, [x0, y0, x1, y1]) {
  const dx = b.x - a.x, dy = b.y - a.y;
  let t0 = 0, t1 = 1;
  for (const [p, q] of [[-dx, a.x - x0 + EPS], [dx, x1 + EPS - a.x], [-dy, a.y - y0 + EPS], [dy, y1 + EPS - a.y]]) {
    if (Math.abs(p) < 1e-12) { if (q < 0) return null; continue; }
    const t = q / p;
    if (p < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
  }
  if (!(t1 - t0 > 1e-9)) return null;
  const at = (t) => ({ x: a.x + dx * t, y: a.y + dy * t, z: 0 });
  return [at(t0), at(t1)];
}
const inside = (p, [x0, y0, x1, y1]) => !!p && p.x >= x0 - EPS && p.x <= x1 + EPS && p.y >= y0 - EPS && p.y <= y1 + EPS;
/** A polygon cut to the rectangle, one edge of it at a time (Sutherland–Hodgman). */
function cutArea(pts, [x0, y0, x1, y1]) {
  let out = pts;
  for (const [k, lim, sign] of [['x', x0, 1], ['x', x1, -1], ['y', y0, 1], ['y', y1, -1]]) {
    const src = out;
    out = [];
    for (let i = 0; i < src.length; i++) {
      const a = src[i], b = src[(i + 1) % src.length], ia = sign * (a[k] - lim) >= -EPS, ib = sign * (b[k] - lim) >= -EPS;
      if (ia) out.push(a);
      if (ia !== ib) { const t = (lim - a[k]) / (b[k] - a[k]); out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }); }
    }
    if (out.length < 3) return [];
  }
  return out;
}

export function clipCadEntities(ents, rect) {
  const out = [];
  const line = (e, a, b) => {
    const s = cutLine(a, b, rect);
    if (!s) return;
    const { vertices, closed, elevation, center, radius, startAngle, endAngle, ...base } = e;
    out.push({ ...base, type: 'LINE', start: s[0], end: s[1] });
  };
  for (const e of ents) {
    if (e.type === 'LINE') line(e, e.start, e.end);
    else if (e.type === 'LWPOLYLINE') {
      const v = e.vertices;
      if (v.every((p) => inside(p, rect))) { out.push(e); continue; }
      for (let i = 0; i + 1 < v.length + (e.closed ? 1 : 0); i++) line(e, v[i], v[(i + 1) % v.length]);
    } else if (e.type === 'CIRCLE' || e.type === 'ARC') {
      const c = e.center, r = e.radius;
      if (c.x - r >= rect[0] && c.x + r <= rect[2] && c.y - r >= rect[1] && c.y + r <= rect[3]) { out.push(e); continue; }
      if (c.x + r < rect[0] || c.x - r > rect[2] || c.y + r < rect[1] || c.y - r > rect[3]) continue;
      const a0 = e.type === 'ARC' ? e.startAngle : 0;
      let sweep = e.type === 'ARC' ? e.endAngle - e.startAngle : 2 * Math.PI;
      if (sweep <= 0) sweep += 2 * Math.PI;
      const n = Math.max(8, Math.ceil(sweep / (Math.PI / 36))), at = (i) => ({ x: c.x + r * Math.cos(a0 + sweep * i / n), y: c.y + r * Math.sin(a0 + sweep * i / n) });
      for (let i = 0; i < n; i++) line(e, at(i), at(i + 1));
    } else if (e.type === 'HATCH') {
      const loops = [];
      for (const l of e.loops) { const v = cutArea(l.polyline.vertices, rect); if (v.length >= 3) loops.push({ ...l, polyline: { ...l.polyline, vertices: v } }); }
      if (loops.length) out.push({ ...e, loops });
    } else if (e.type === 'DIMENSION') { if (inside(e.xline1, rect) && inside(e.xline2, rect)) out.push(e); }
    else if (inside(e.insert || e.position || e.center, rect)) out.push(e);
  }
  return out;
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * model-underlay.js — a drawing kept under a plan: what is read from it, where it goes, and what the Draw tools can snap to
 * (0.13 FX.884). No DOM: bin/test-bimcraft.mjs --underlay runs it in Node. Plan millimeters unless said otherwise.
 *
 *   insUnitMm(code) → mm per drawing unit for a DWG / DXF $INSUNITS code, or 0 when the code says nothing we know
 *   underlayParts(model, { unitMm, max }) → { lines, curves, points, cut, left: { text, hatch, dimension, xref, off, other } }
 *       model space with its blocks opened: `lines` straight polylines (flat [x, y, …]), `curves` arcs, circles, ellipses,
 *       splines and bulged pieces as polylines (an even number of steps, so the middle vertex is the middle of an arc),
 *       `points` [[x, y]] (POINT entities, circle centers, block insertion points). `max` = vertices kept; `cut` = objects
 *       left out past it; `left` = what is not kept, by kind.
 *       MW.657: `detail` = what Explode drawing needs besides: { lineLayers, curveLayers (the layer of each), circular (indices of
 *       curves that are true circular arcs), texts [{ p, s, h, rot, layer }], hatches [{ layer, pattern, rings [flat] }],
 *       extra [{ layer, pts }] (dimension linework, not part of the underlay) }.
 *   mapPlacement(georef, storeyMm, at) → { a, b, tx, ty }   drawing mm that are map grid coordinates → plan mm
 *       (ifc-geo.js readGeoref 'map', the storey's placement in mm); `at` = a drawing point to work it out round
 *   shift(dx, dy) → { a, b, tx, ty } · place(T, x, y) → [x, y] · placeFlat(T, flat) → flat
 *   boundsOf({ lines, curves, points }) → { x0, y0, x1, y1 } | null
 *   underlayIndex({ lines, straight, points }) → near(p, tol) → { pts: [{ p, kind: 'end' | 'mid' }], segs: [{ a, b, src }] }
 *       `lines` = every polyline, the first `straight` of them straight (each piece gives its ends and middle); the rest are
 *       curves (their ends and middle; a closed one its quarter points). segs: the nearest 40 within tol.
 */
import { ellipsePoints, splinePoints, planOcs, mtextLines, plainText } from './dwg-compile.js';
import { inv4, apply4 } from './ifc-util.js';

const US_FOOT = 1200000 / 3937;
const INS_MM = { 1: 25.4, 2: 304.8, 3: 1609344, 4: 1, 5: 10, 6: 1000, 7: 1e6, 8: 0.0000254, 9: 0.0254, 10: 914.4, 13: 0.001, 14: 100, 15: 10000, 16: 100000, 21: US_FOOT, 22: US_FOOT / 12, 23: US_FOOT * 3, 24: US_FOOT * 5280 };
export const US_FOOT_MM = US_FOOT;
export const insUnitMm = (code) => INS_MM[code] || 0;

export const MAX_VERTICES = 150000;
const TAU = Math.PI * 2, MAX_VISITS = 2e6, MAX_DEPTH = 8;

// affine [a, b, c, d, e, f]: x' = a x + c y + e, y' = b x + d y + f
const mul = (p, q) => [p[0] * q[0] + p[2] * q[1], p[1] * q[0] + p[3] * q[1], p[0] * q[2] + p[2] * q[3], p[1] * q[2] + p[3] * q[3], p[0] * q[4] + p[2] * q[5] + p[4], p[1] * q[4] + p[3] * q[5] + p[5]];
const at = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

/** A circular arc as flat points: an even number of steps of about 5°. A whole circle: 72 steps (its quarters are vertices). */
function arcFlat(cx, cy, r, a0, sweep) {
  let n = Math.abs(Math.abs(sweep) - TAU) < 1e-9 ? 72 : Math.max(4, Math.ceil(Math.abs(sweep) / TAU * 72));
  if (n % 2) n++;
  const out = [];
  for (let i = 0; i <= n; i++) { const a = a0 + sweep * (i / n); out.push(cx + r * Math.cos(a), cy + r * Math.sin(a)); }
  return out;
}
/** A bulged polyline piece p → q as flat points (bulge = tan of a quarter of the angle, + anticlockwise). */
function bulgeFlat(p, q, bulge) {
  const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy);
  if (d < 1e-12) return null;
  const sweep = 4 * Math.atan(bulge), r = d / (2 * Math.sin(sweep / 2)), h = r * Math.cos(sweep / 2);
  const cx = (p.x + q.x) / 2 - dy / d * h, cy = (p.y + q.y) / 2 + dx / d * h;
  const out = arcFlat(cx, cy, Math.abs(r), Math.atan2(p.y - cy, p.x - cx), sweep);
  out[0] = p.x; out[1] = p.y; out[out.length - 2] = q.x; out[out.length - 1] = q.y;   // the drawn ends, exactly
  return out;
}

/** A matrix that keeps circles circles (turned, mirrored, scaled alike both ways). */
const keepsCircles = (m) => { const a = Math.hypot(m[0], m[1]), b = Math.hypot(m[2], m[3]); return a > 0 && Math.abs(a - b) <= 1e-7 * a && Math.abs(m[0] * m[2] + m[1] * m[3]) <= 1e-7 * a * b; };
const MAX_DETAIL = 20000;
/** The drawing's hatch pattern name as one of BimCraft's six. */
const patternOf = (e) => (e.solid ? 'solid' : /conc/i.test(e.pattern) ? 'concrete' : /insul/i.test(e.pattern) ? 'insulation' : /earth/i.test(e.pattern) ? 'earth' : /net|cross|ansi37/i.test(e.pattern) ? 'cross' : 'diagonal');
/** One boundary of a hatch as flat points in its own coordinates. */
function loopFlat(loop) {
  const out = [];
  if (loop.polyline) {
    const v = loop.polyline.vertices || [];
    for (let i = 0; i < v.length; i++) {
      const p = v[i], q = v[(i + 1) % v.length], f = Math.abs(p.bulge || 0) > 1e-9 ? bulgeFlat(p, q, p.bulge) : null;
      if (f) out.push(...f.slice(0, -2)); else out.push(p.x, p.y);
    }
    return out;
  }
  for (const g of loop.edges || []) {
    let f = null;
    if (g.type === 'line') f = [g.start.x, g.start.y, g.end.x, g.end.y];
    else if (g.type === 'arc' || g.type === 'ellipse') {
      let sweep = ((g.endAngle - g.startAngle) % TAU + TAU) % TAU; if (!sweep) sweep = TAU;
      if (g.type === 'arc') f = arcFlat(g.center.x, g.center.y, g.radius, g.ccw ? g.startAngle : -g.startAngle, g.ccw ? sweep : -sweep);
      else { f = [...ellipsePoints(g.center, g.majorAxis, g.ratio, g.ccw ? g.startAngle : -g.endAngle, g.ccw ? g.endAngle : -g.startAngle)]; if (!g.ccw) { const r = []; for (let i = f.length - 2; i >= 0; i -= 2) r.push(f[i], f[i + 1]); f = r; } }
    } else if (g.type === 'spline') f = (g.fit?.length ? g.fit : g.control || []).flatMap((q) => [q.x, q.y]);
    if (f) out.push(...f.slice(0, -2));
  }
  return out;
}

export function underlayParts(model, { unitMm = 0, max = MAX_VERTICES } = {}) {
  const um = unitMm > 0 ? unitMm : insUnitMm(model.header?.INSUNITS) || 1;
  const blocks = new Map((model.blocks || []).map((b) => [b.name, b]));
  const ms = (model.blocks || []).find((b) => /^\*model_space$/i.test(b.name));
  const off = new Set((model.tables?.layers || []).filter((l) => l.off || l.frozen).map((l) => l.name));
  const lines = [], curves = [], points = [];
  const left = { text: 0, hatch: 0, dimension: 0, xref: 0, off: 0, other: 0 };
  const detail = { lineLayers: [], curveLayers: [], circular: [], texts: [], hatches: [], extra: [] };
  let used = 0, cut = 0, visits = 0, cur = '0', aside = false;   // aside: a dimension's block, kept only for Explode
  const fits = (n) => { if (used + n > max) { cut++; return false; } used += n; return true; };
  const poly = (list, m, flat, circle = false) => {
    if (flat.length < 4) return;
    const out = new Array(flat.length);
    for (let i = 0; i < flat.length; i += 2) {
      const q = at(m, flat[i], flat[i + 1]);
      if (!Number.isFinite(q[0]) || !Number.isFinite(q[1])) return;
      out[i] = q[0] * um; out[i + 1] = q[1] * um;
    }
    if (aside) { if (detail.extra.length < MAX_DETAIL) detail.extra.push({ layer: cur, pts: out }); return; }
    if (!fits(out.length / 2)) return;
    list.push(out);
    if (list === lines) detail.lineLayers.push(cur);
    else { if (circle && keepsCircles(m)) detail.circular.push(curves.length - 1); detail.curveLayers.push(cur); }
  };
  /** Words of the drawing: (x, y) = the left end of the first baseline in the coordinates of `m`, height and turn there. */
  const words = (m, x, y, height, rot, s) => {
    if (!s.trim() || !(height > 0) || detail.texts.length >= MAX_DETAIL) return;
    const q = at(m, x, y), d = [m[0] * Math.cos(rot) + m[2] * Math.sin(rot), m[1] * Math.cos(rot) + m[3] * Math.sin(rot)], k = Math.hypot(d[0], d[1]);
    if (!Number.isFinite(q[0]) || !Number.isFinite(q[1]) || !(k > 0)) return;
    const flipped = m[0] * m[3] - m[1] * m[2] < 0;   // mirrored words are written the readable way round
    detail.texts.push({ p: [q[0] * um, q[1] * um], s, h: height * k * um, rot: Math.atan2(d[1], d[0]) * 360 / TAU + (flipped ? 180 : 0), layer: cur });
  };
  function lineText(m, e) {
    const s = plainText(e.value ?? e.text ?? ''), h = e.height || 0, ha = e.hAlign || 0, va = e.vAlign || 0;
    const p = (ha || va) && e.align && (e.align.x || e.align.y) ? e.align : e.insert;
    if (!p) return;
    const rot = e.rotation || 0, w = 0.6 * h * s.length * (e.widthFactor || 1);
    const dx = ha === 1 || ha === 4 ? -w / 2 : ha === 2 ? -w : 0, dy = ha === 4 || va === 2 ? -h / 2 : va === 3 ? -h : 0;
    words(m, p.x + dx * Math.cos(rot) - dy * Math.sin(rot), p.y + dx * Math.sin(rot) + dy * Math.cos(rot), h, rot, s);
  }
  function paragraph(m, e) {
    const list = mtextLines(e.value).map((l) => l.trimEnd());
    while (list.length && !list[list.length - 1]) list.pop();
    if (!list.length || !e.insert) return;
    const h = e.height || 0, rot = e.xAxis && (e.xAxis.x || e.xAxis.y) ? Math.atan2(e.xAxis.y, e.xAxis.x) : e.rotation || 0;
    const ap = (e.attach || 1) - 1, ha = ap % 3, row = Math.floor(ap / 3), total = h * 1.667 * (e.lineSpacing || 1) * (list.length - 1);
    const dy = row === 0 ? -h : row === 1 ? total / 2 - h / 2 : total, w = 0.6 * h * Math.max(...list.map((l) => l.length)), dx = ha === 1 ? -w / 2 : ha === 2 ? -w : 0;
    words(m, e.insert.x + dx * Math.cos(rot) - dy * Math.sin(rot), e.insert.y + dx * Math.sin(rot) + dy * Math.cos(rot), h, rot, list.join('\n'));
  }
  function fill(m, e) {
    const rings = [];
    for (const loop of e.loops || []) {
      const f = loopFlat(loop);
      if (f.length < 6) continue;
      const out = [];
      for (let i = 0; i + 1 < f.length; i += 2) { const q = at(m, f[i], f[i + 1]); out.push(q[0] * um, q[1] * um); }
      if (out.every(Number.isFinite)) rings.push(out);
    }
    if (rings.length && detail.hatches.length < MAX_DETAIL) detail.hatches.push({ layer: cur, pattern: patternOf(e), rings });
  }
  const point = (m, x, y) => { if (aside) return; const q = at(m, x, y); if (Number.isFinite(q[0]) && Number.isFinite(q[1]) && fits(1)) points.push([q[0] * um, q[1] * um]); };

  /** A polyline: its straight runs kept whole, each bulged piece a curve of its own. */
  function path(m, vs, closed) {
    const n = vs.length;
    let run = [];
    const flush = () => { if (run.length >= 4) poly(lines, m, run); run = []; };
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const p = vs[i], q = vs[(i + 1) % n];
      if (Math.abs(p.bulge || 0) > 1e-9) { flush(); const f = bulgeFlat(p, q, p.bulge); if (f) poly(curves, m, f, true); continue; }
      if (!run.length) run.push(p.x, p.y);
      run.push(q.x, q.y);
    }
    flush();
  }
  function walk(e, m0, parent, depth) {
    if (e.invisible || e.type === 'ATTDEF') return;
    if (++visits > MAX_VISITS) { cut++; return; }
    const own = e.layer || '0', layer = own === '0' && parent ? parent : own;
    if (off.has(layer)) { left.off++; return; }
    const m = e.extrusion && e.extrusion.z < -0.5 ? mul(m0, [-1, 0, 0, 1, 0, 0]) : m0;
    cur = layer;
    switch (e.type) {
      case 'LINE': poly(lines, m0, [e.start.x, e.start.y, e.end.x, e.end.y]); break;   // world coordinates, never mirrored
      case 'LWPOLYLINE': path(m, e.vertices || [], !!e.closed); break;
      case 'POLYLINE_2D': path(m, (e.vertices || []).filter((v) => !(v.flags & 16)), !!e.closed); break;
      case 'POLYLINE_3D': path(m0, (e.vertices || []).filter((v) => !(v.flags & 16)).map((v) => ({ x: v.x ?? v.point?.x, y: v.y ?? v.point?.y })), !!e.closed); break;
      case 'ARC': {
        let sweep = ((e.endAngle - e.startAngle) % TAU + TAU) % TAU; if (!sweep) sweep = TAU;
        poly(curves, m, arcFlat(e.center.x, e.center.y, e.radius, e.startAngle, sweep), true);
        break;
      }
      case 'CIRCLE': poly(curves, m, arcFlat(e.center.x, e.center.y, e.radius, 0, TAU), true); point(m, e.center.x, e.center.y); break;
      case 'ELLIPSE': poly(curves, m0, [...ellipsePoints(e.center, e.majorAxis, e.ratio, e.startParam, e.endParam)]); break;
      case 'SPLINE': poly(curves, m0, [...splinePoints(e)]); break;
      case 'POINT': { const p = e.position || e.point || e.location; if (p) point(m0, p.x, p.y); else left.other++; break; }
      case 'LEADER': poly(lines, m0, (e.vertices || []).flatMap((v) => [v.x, v.y])); break;
      case 'MLINE': poly(lines, m0, (e.vertices || []).flatMap((v) => [v.point.x, v.point.y])); break;
      case 'SOLID': case 'TRACE': case '3DFACE': {
        const p = e.points || [], ring = (e.type === '3DFACE' ? [p[0], p[1], p[2], p[3], p[0]] : [p[0], p[1], p[3] || p[2], p[2], p[0]]).filter(Boolean);
        poly(lines, e.type === '3DFACE' ? m0 : m, ring.flatMap((q) => [q.x, q.y]));
        break;
      }
      case 'INSERT': case 'MINSERT': {
        const b = blocks.get(e.block);
        if (!b) { left.other++; break; }
        if (b.flags & 4) { left.xref++; break; }
        if (depth >= MAX_DEPTH) { left.other++; break; }
        const tilt = planOcs(e.extrusion, e.insert.z || 0), im = tilt ? mul(m0, tilt) : m;
        const base = b.base || { x: 0, y: 0 }, sx = e.scale?.x || 1, sy = e.scale?.y || 1, c = Math.cos(e.rotation || 0), s = Math.sin(e.rotation || 0);
        if (!depth) point(im, e.insert.x, e.insert.y);
        const turn = mul([1, 0, 0, 1, e.insert.x, e.insert.y], [c, s, -s, c, 0, 0]);
        for (let r = 0; r < Math.max(1, e.rows || 1); r++) for (let k = 0; k < Math.max(1, e.cols || 1); k++) {
          const local = mul(turn, mul([sx, 0, 0, sy, 0, 0], [1, 0, 0, 1, -base.x + k * (e.colSpacing || 0) / sx, -base.y + r * (e.rowSpacing || 0) / sy]));
          const sub = mul(im, local);
          for (const be of b.entities || []) walk(be, sub, layer, depth + 1);
        }
        const shown = (e.attribs || []).filter((a) => !(a.flags & 1));
        if (!aside) left.text += shown.length;
        for (const a of shown) { cur = !a.layer || a.layer === '0' ? layer : a.layer; lineText(a.extrusion && a.extrusion.z < -0.5 ? mul(m0, [-1, 0, 0, 1, 0, 0]) : m0, a); }
        break;
      }
      case 'TEXT': case 'ATTRIB': if (!aside) left.text++; lineText(m, e); break;
      case 'MTEXT': if (!aside) left.text++; paragraph(m0, e); break;
      case 'MULTILEADER': left.text++; break;
      case 'HATCH': left.hatch++; fill(m, e); break;
      default:
        if (/DIMENSION/.test(e.type)) {
          left.dimension++;
          const b = blocks.get(e.block);
          if (b && !aside && depth < MAX_DEPTH) { aside = true; for (const be of b.entities || []) walk(be, m0, layer, depth + 1); aside = false; }
        } else if (!aside) left.other++;
    }
  }
  for (const e of ms?.entities || []) walk(e, [1, 0, 0, 1, 0, 0], '', 0);
  return { unitMm: um, lines, curves, points, cut, left, detail };
}

// ------------------------------------------------------------------------------------------------------------ where it goes
export const shift = (dx, dy) => ({ a: 1, b: 0, tx: dx, ty: dy });
export const place = (T, x, y) => [T.a * x - T.b * y + T.tx, T.b * x + T.a * y + T.ty];
export function placeFlat(T, flat) {
  const out = new Array(flat.length);
  for (let i = 0; i + 1 < flat.length; i += 2) { out[i] = T.a * flat[i] - T.b * flat[i + 1] + T.tx; out[i + 1] = T.b * flat[i] + T.a * flat[i + 1] + T.ty; }
  return out;
}
/** Drawing mm read as map grid coordinates → plan mm of a storey, through the file's map conversion. */
export function mapPlacement(g, storeyMm, near = [0, 0]) {
  if (!g || g.kind !== 'map' || !storeyMm) return null;
  const toFile = inv4(g.matrix), toPlan = inv4(storeyMm), k = g.fileUnitM * 1000;
  const f = (x, y) => {
    const q = apply4(toFile, x / 1000 / g.mapUnitM, y / 1000 / g.mapUnitM, 0);
    const r = apply4(toPlan, q[0] * k, q[1] * k, q[2] * k);
    return [r[0], r[1]];
  };
  const step = 100000, o = f(near[0], near[1]), x = f(near[0] + step, near[1]);
  const a = (x[0] - o[0]) / step, b = (x[1] - o[1]) / step;
  if (!(Math.hypot(a, b) > 0)) return null;
  return { a, b, tx: o[0] - (a * near[0] - b * near[1]), ty: o[1] - (b * near[0] + a * near[1]) };
}

export function boundsOf({ lines = [], curves = [], points = [] }) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const g = (x, y) => { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; };
  for (const list of [lines, curves]) for (const f of list) for (let i = 0; i + 1 < f.length; i += 2) g(f[i], f[i + 1]);
  for (const p of points) g(p[0], p[1]);
  return Number.isFinite(x0) ? { x0, y0, x1, y1 } : null;
}

// ------------------------------------------------------------------------------------------------------------------ snapping
const A_END = 1, B_END = 2, MID = 4, A_MID = 8, NEAREST = 40, LONG = 64;
export function underlayIndex({ lines = [], straight = lines.length, points = [] }) {
  const segs = [];
  lines.forEach((f, id) => {
    const n = f.length / 2 - 1, curved = id >= straight;
    const closed = curved && Math.hypot(f[0] - f[f.length - 2], f[1] - f[f.length - 1]) < 1e-3;
    for (let i = 0; i < n; i++) {
      let flags = 0;
      if (!curved) flags = A_END | B_END | MID;
      else {
        if (closed) { if (n % 4 === 0 && i % (n / 4) === 0) flags |= A_END; }
        else {
          if (!i) flags |= A_END;
          if (i === n - 1) flags |= B_END;
          if (n % 2 === 0 && i === n / 2) flags |= A_MID;
        }
      }
      segs.push({ x1: f[2 * i], y1: f[2 * i + 1], x2: f[2 * i + 2], y2: f[2 * i + 3], src: id, flags, curved });
    }
  });
  const bb = boundsOf({ lines, points });
  const cell = bb ? Math.max(1000, Math.max(bb.x1 - bb.x0, bb.y1 - bb.y0) / 512) : 1000;
  const grid = new Map(), long = [];
  const c = (v) => Math.floor(v / cell);
  const put = (key, kind, v) => { let g = grid.get(key); if (!g) { g = { s: [], p: [] }; grid.set(key, g); } g[kind].push(v); };
  for (const s of segs) {
    const i0 = c(Math.min(s.x1, s.x2)), i1 = c(Math.max(s.x1, s.x2)), j0 = c(Math.min(s.y1, s.y2)), j1 = c(Math.max(s.y1, s.y2));
    if ((i1 - i0 + 1) * (j1 - j0 + 1) > LONG) { long.push(s); continue; }
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) put(i + ',' + j, 's', s);
  }
  for (const p of points) put(c(p[0]) + ',' + c(p[1]), 'p', p);

  return function near(p, tol) {
    const [x, y] = p, found = new Set(), pts = [], hits = [];
    const i0 = c(x - tol), i1 = c(x + tol), j0 = c(y - tol), j1 = c(y + tol);
    let cands = long, loose = points;
    if ((i1 - i0 + 1) * (j1 - j0 + 1) > 400) cands = segs;   // zoomed far out: every piece
    else {
      cands = long.slice(); loose = [];
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const g = grid.get(i + ',' + j); if (g) { for (const s of g.s) cands.push(s); for (const q of g.p) loose.push(q); } }
    }
    const offer = (qx, qy, kind) => { if (Math.hypot(qx - x, qy - y) <= tol) pts.push({ p: [qx, qy], kind }); };
    for (const s of cands) {
      if (found.has(s)) continue;
      found.add(s);
      const dx = s.x2 - s.x1, dy = s.y2 - s.y1, l2 = dx * dx + dy * dy;
      const u = l2 ? Math.max(0, Math.min(1, ((x - s.x1) * dx + (y - s.y1) * dy) / l2)) : 0;
      const d = Math.hypot(x - s.x1 - dx * u, y - s.y1 - dy * u);
      if (d > tol) continue;
      hits.push({ d, s });
      if (s.flags & A_END) offer(s.x1, s.y1, 'end');
      if (s.flags & B_END) offer(s.x2, s.y2, 'end');
      if (s.flags & A_MID) offer(s.x1, s.y1, 'mid');
      if (s.flags & MID) offer((s.x1 + s.x2) / 2, (s.y1 + s.y2) / 2, 'mid');
    }
    for (const q of loose) offer(q[0], q[1], 'end');
    hits.sort((m, n) => m.d - n.d);
    return { pts, segs: hits.slice(0, NEAREST).map(({ s }) => ({ a: [s.x1, s.y1], b: [s.x2, s.y2], src: s.src })) };
  };
}

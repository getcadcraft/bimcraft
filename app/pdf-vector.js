/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — PDF operator names and data fields; nothing here is read by a person. */
/**
 * pdf-vector.js — the vector content of a PDF page, for PDFATTACH (snapping, plotting) and PDFIMPORT (0.7 D7.24). DOM-free,
 * tested in Node with pdf.js's legacy build. The PDF is untrusted input: nothing here evaluates anything, every count is capped
 * and every number checked.
 *
 *   const page = await extractPage(pdfjs, pdfPage, { maxShapes })
 *     → { w, h,                       the page as displayed (rotation applied), in PDF points, origin lower-left, y up
 *         shapes: [{ stroke: '#rrggbb'|null, fill: '#rrggbb'|null, eo, lw (pt), subs: [{ closed, ops: [['M',x,y], ['L',x,y], ['C',x1,y1,x2,y2,x,y], …] }] }],
 *         texts: [{ s, x, y, h, rot, w }],   position of the baseline start, text height, angle (radians), advance width
 *         images: n (pictures in the page), pictures: [{ m: matrix of the picture's unit square, w, h (pixels), rgb, alpha?, bitmap? }], picSkipped: n (masks and ones that could not be read),
 *         truncated: bool }  (a shape may carry dash: [on, off, …] in points; a text font: the family pdf.js names)
 *     A shape filled with a pattern carries pattern: { families: [{ dx, dy (line direction), gap (between lines), ox, oy (a point on one) }] } when
 *     the pattern cell is straight lines that tile without breaks, else { families: null, step (the cell's size), cell? (what the cell
 *     holds: { marks: 'dots'|'lines'|'curves'|'picture', segs?, box, m (cell → page), xs, ys }) }. A shaded fill (a shading pattern, or the
 *     `sh` operator, which fills the clip in force) carries pattern: { families: null, shading: { kind: 'axial'|'radial', p0, p1, r0, r1
 *     (page points), stops: [[t, '#rrggbb']] } }; an `sh` shape also carries shade: 'sh' (it has no outline of its own). A picture under a clip path
 *     carries clip: [[x, y], …] (the part of it that shows) and clipApprox when the clip had to be simplified; one clipped away is counted in picSkipped.
 *   segmentsOf(page, opts)      → { segs: Float64Array [x1,y1,x2,y2, …], curve: Uint8Array, n } flattened for snapping (pdf-snap.js)
 *   viewMatrix(view, rotate)    → [a b c d e f]: PDF user space → displayed page
 */

export const MAX_SHAPES = 300000;
export const MAX_TEXTS = 60000;
export const MAX_PICS = 200;
const MAX_PIC_PIXELS = 50e6;
export const MAX_CLIP_PTS = 512;   // corners of one clip outline
const MAX_CLIPS = 64;              // clips in force at once
const MAX_CELL_OPS = 4000, MAX_CELL_SEGS = 200, MAX_PATTERN_SEGS = 40000, LATTICE = 12;   // the last but one: cell pieces read per page

const mul = (m, k) => [m[0] * k[0] + m[2] * k[1], m[1] * k[0] + m[3] * k[1], m[0] * k[2] + m[2] * k[3], m[1] * k[2] + m[3] * k[3], m[0] * k[4] + m[2] * k[5] + m[4], m[1] * k[4] + m[3] * k[5] + m[5]];

/** PDF user space → the page as displayed: lower-left origin, y up, the page's /Rotate (clockwise multiples of 90) applied. */
export function viewMatrix(view, rotate = 0) {
  const [x0, y0, x1, y1] = view, W = x1 - x0, H = y1 - y0;
  switch (((rotate % 360) + 360) % 360) {
    case 90: return [0, -1, 1, 0, -y0, W + x0];
    case 180: return [-1, 0, 0, -1, W + x0, H + y0];
    case 270: return [0, 1, -1, 0, H + y0, -x0];
    default: return [1, 0, 0, 1, -x0, -y0];
  }
}
/** The displayed page's size [w, h] in points. */
export function displaySize(view, rotate = 0) {
  const W = Math.abs(view[2] - view[0]), H = Math.abs(view[3] - view[1]);
  return ((rotate % 180) + 180) % 180 === 90 ? [H, W] : [W, H];
}

const hex2 = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
/** A colour argument of pdf.js (a '#rrggbb' string, or an array of three 0–255 numbers) → '#rrggbb', or null. */
function colorOf(a) {
  if (typeof a === 'string') return /^#[0-9a-f]{6}$/i.test(a) ? a.toLowerCase() : null;
  const c = a && (a.length === 1 ? a[0] : a);
  if (typeof c === 'string') return colorOf(c);
  if (!c || c.length < 3 || ![0, 1, 2].every((i) => Number.isFinite(+c[i]))) return null;
  return '#' + hex2(c[0]) + hex2(c[1]) + hex2(c[2]);
}

/** The font family a text run names (pdf.js text styles), or ''. */
function fontOf(styles, name) { const f = styles && name && styles[name]?.fontFamily; return typeof f === 'string' ? f.slice(0, 80) : ''; }

/** A pdf.js path (DrawOPS numbers and points) through `m` → { closed, ops } per subpath. */
function subpaths(d, m) {
  const X = (x, y) => m[0] * x + m[2] * y + m[4], Y = (x, y) => m[1] * x + m[3] * y + m[5];
  const subs = [];
  let cur = null, sx = 0, sy = 0, px = 0, py = 0;
  const ok = (...v) => v.every(Number.isFinite);
  for (let k = 0; k < d.length;) {
    const c = d[k];
    if (c === 0) { const x = X(d[k + 1], d[k + 2]), y = Y(d[k + 1], d[k + 2]); if (!ok(x, y)) break; cur = { closed: false, ops: [['M', x, y]] }; subs.push(cur); sx = px = x; sy = py = y; k += 3; }
    else if (c === 1 && cur) { const x = X(d[k + 1], d[k + 2]), y = Y(d[k + 1], d[k + 2]); if (!ok(x, y)) break; cur.ops.push(['L', x, y]); px = x; py = y; k += 3; }
    else if (c === 2 && cur) {
      const c1x = X(d[k + 1], d[k + 2]), c1y = Y(d[k + 1], d[k + 2]), c2x = X(d[k + 3], d[k + 4]), c2y = Y(d[k + 3], d[k + 4]), x = X(d[k + 5], d[k + 6]), y = Y(d[k + 5], d[k + 6]);
      if (!ok(c1x, c1y, c2x, c2y, x, y)) break;
      cur.ops.push(['C', c1x, c1y, c2x, c2y, x, y]); px = x; py = y; k += 7;
    } else if (c === 3 && cur) {   // quadratic → cubic
      const qx = X(d[k + 1], d[k + 2]), qy = Y(d[k + 1], d[k + 2]), x = X(d[k + 3], d[k + 4]), y = Y(d[k + 3], d[k + 4]);
      if (!ok(qx, qy, x, y)) break;
      cur.ops.push(['C', px + 2 / 3 * (qx - px), py + 2 / 3 * (qy - py), x + 2 / 3 * (qx - x), y + 2 / 3 * (qy - y), x, y]); px = x; py = y; k += 5;
    } else if (c === 4 && cur) { cur.closed = true; px = sx; py = sy; k += 1; }
    else break;   // an operator this reader does not know: the rest of the path is dropped
  }
  return subs;
}

// ---------------------------------------------------------------------------------------------------- clip outlines
const area2 = (p) => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a; };
function isConvex(p) {
  let sign = 0, turn = 0;
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length], c = p[(i + 2) % p.length];
    const ux = b[0] - a[0], uy = b[1] - a[1], vx = c[0] - b[0], vy = c[1] - b[1], z = ux * vy - uy * vx;
    turn += Math.atan2(z, ux * vx + uy * vy);
    if (Math.abs(z) > 1e-9) { if (sign && Math.sign(z) !== sign) return false; sign = Math.sign(z); }
  }
  return Math.abs(turn) < 2 * Math.PI + 0.01;   // a star turns round twice
}
/** `subject` cut to the convex polygon `clip` (Sutherland–Hodgman). */
function cutTo(subject, clip) {
  let out = subject;
  const dir = Math.sign(area2(clip)) || 1;
  for (let i = 0; i < clip.length && out.length; i++) {
    const a = clip[i], b = clip[(i + 1) % clip.length];
    const side = (p) => dir * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]));
    const next = [];
    for (let k = 0; k < out.length; k++) {
      const p = out[k], q = out[(k + 1) % out.length], sp = side(p), sq = side(q);
      if (sp >= -1e-9) next.push(p);
      if ((sp > 1e-9 && sq < -1e-9) || (sp < -1e-9 && sq > 1e-9)) { const u = sp / (sp - sq); next.push([p[0] + u * (q[0] - p[0]), p[1] + u * (q[1] - p[1])]); }
    }
    out = next.filter((p, k) => !k || Math.hypot(p[0] - next[k - 1][0], p[1] - next[k - 1][1]) > 1e-7);
    if (out.length > 1 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) <= 1e-7) out.pop();
    if (out.length > MAX_CLIP_PTS * 2) break;
  }
  return out;
}
/** A clip path's subpaths → one outline { pts, convex, approx } (the largest; curves as short pieces; at most MAX_CLIP_PTS corners). */
function clipOutline(subs) {
  let best = null, many = 0, approx = false;
  for (const s of subs) {
    const pts = [];
    let px = 0, py = 0;
    for (const o of s.ops) {
      if (pts.length > MAX_CLIP_PTS * 8) { approx = true; break; }
      if (o[0] === 'C') {
        for (let k = 1; k <= 12; k++) { const t = k / 12, u = 1 - t; pts.push([u * u * u * px + 3 * u * u * t * o[1] + 3 * u * t * t * o[3] + t * t * t * o[5], u * u * u * py + 3 * u * u * t * o[2] + 3 * u * t * t * o[4] + t * t * t * o[6]]); }
        px = o[5]; py = o[6];
      } else { px = o[1]; py = o[2]; pts.push([px, py]); }
    }
    while (pts.length > 1 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) <= 1e-7) pts.pop();
    if (pts.length < 3) continue;
    many++;
    if (!best || Math.abs(area2(pts)) > Math.abs(area2(best))) best = pts;
  }
  if (!best) return { pts: [], convex: true, approx };
  if (many > 1) approx = true;   // a clip of several pieces (or with holes): a picture takes one outline
  if (best.length > MAX_CLIP_PTS) { const step = Math.ceil(best.length / MAX_CLIP_PTS); best = best.filter((_, i) => i % step === 0); approx = true; }
  return { pts: best, convex: isConvex(best), approx };
}
/** The part of a picture (matrix `m` of its unit square) that the clips let through → null (all of it), 'hidden', or { pts, approx }. */
export function clipPicture(m, clips) {
  const quad = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([x, y]) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]);
  const whole = Math.abs(area2(quad));
  let shown = quad, approx = false;
  for (const c of clips) {
    if (c.pts.length < 3) return 'hidden';
    const before = Math.abs(area2(shown));
    let next;
    if (c.convex) next = cutTo(shown, c.pts);
    else if (isConvex(shown)) next = cutTo(c.pts, shown);
    else { approx = true; continue; }
    if (next.length < 3 || Math.abs(area2(next)) <= whole * 1e-9) return 'hidden';
    if (c.approx && Math.abs(area2(next)) < before * (1 - 1e-6)) approx = true;
    shown = next;
  }
  if (Math.abs(area2(shown)) >= whole * (1 - 1e-4)) return null;
  if (shown.length > MAX_CLIP_PTS) { const step = Math.ceil(shown.length / MAX_CLIP_PTS); shown = shown.filter((_, i) => i % step === 0); approx = true; }
  return { pts: shown, approx };
}

// ---------------------------------------------------------------------------------------------------- tiling patterns
/** The straight stroked pieces of a pattern cell, in pattern space, cut to the cell's box; null when the cell holds anything else. */
function cellSegments(OPS, ir, box) {
  const fn = ir?.fnArray, args = ir?.argsArray;
  if (!fn || !args || fn.length > MAX_CELL_OPS) return null;
  const STROKE = new Set([OPS.stroke, OPS.closeStroke]);
  const QUIET = new Set([OPS.setLineWidth, OPS.setLineCap, OPS.setLineJoin, OPS.setMiterLimit, OPS.setGState, OPS.setStrokeRGBColor, OPS.setFillRGBColor, OPS.setStrokeTransparent, OPS.setFillTransparent,
    OPS.setFlatness, OPS.setRenderingIntent, OPS.dependency, OPS.clip, OPS.eoClip, OPS.endPath, OPS.beginMarkedContent, OPS.beginMarkedContentProps, OPS.endMarkedContent].filter((x) => x !== undefined));
  let ctm = [1, 0, 0, 1, 0, 0], color = null;
  const stack = [], segs = [];
  const [bx0, by0, bx1, by1] = box;
  const add = (ax, ay, cx, cy) => {   // Liang–Barsky: what of the piece lies in the cell's box
    const dx = cx - ax, dy = cy - ay;
    let t0 = 0, t1 = 1;
    for (const [p, q] of [[-dx, ax - bx0], [dx, bx1 - ax], [-dy, ay - by0], [dy, by1 - ay]]) {
      if (p === 0) { if (q < -1e-6) return; continue; }
      const r = q / p;
      if (p < 0) t0 = Math.max(t0, r); else t1 = Math.min(t1, r);
    }
    if (t1 - t0 > 1e-9 && Math.hypot(dx, dy) * (t1 - t0) > 1e-6) segs.push([ax + t0 * dx, ay + t0 * dy, ax + t1 * dx, ay + t1 * dy]);
  };
  for (let i = 0; i < fn.length; i++) {
    const f = fn[i], a = args[i];
    if (f === OPS.save) stack.push(ctm);
    else if (f === OPS.restore) ctm = stack.pop() || ctm;
    else if (f === OPS.transform && a?.length >= 6) ctm = mul(ctm, Array.from(a));
    else if (f === OPS.paintFormXObjectBegin) { stack.push(ctm); if (a?.[0]?.length >= 6) ctm = mul(ctm, Array.from(a[0])); }
    else if (f === OPS.paintFormXObjectEnd) ctm = stack.pop() || ctm;
    else if (f === OPS.setDash) { if (a?.[0]?.length) return null; }
    else if (f === OPS.setStrokeRGBColor) color = colorOf(a) || color;
    else if (f === OPS.constructPath) {
      const op = a?.[0], d = a?.[1]?.[0];
      if (op === OPS.endPath) continue;
      if (!STROKE.has(op)) return null;   // a filled mark is not a line
      if (!d) continue;
      for (const sub of subpaths(d, ctm)) {
        let px = 0, py = 0, sx = 0, sy = 0;
        for (const o of sub.ops) {
          if (o[0] === 'M') { px = sx = o[1]; py = sy = o[2]; continue; }
          if (o[0] === 'C') return null;
          add(px, py, o[1], o[2]); px = o[1]; py = o[2];
          if (segs.length > MAX_CELL_SEGS) return null;
        }
        if (sub.closed || op === OPS.closeStroke) add(px, py, sx, sy);
      }
    } else if (!QUIET.has(f)) return null;   // text, a picture, a shade, another pattern
  }
  return segs.length ? { segs, color } : null;
}

/** The greatest length both are whole multiples of (within eps). */
function commonStep(a, b, eps) { let x = Math.abs(a), y = Math.abs(b); if (x < y) [x, y] = [y, x]; for (let i = 0; i < 40 && y > eps; i++) { const r = x % y; x = y; y = r > y - eps ? 0 : r; } return x; }

/** Cell pieces repeated every (xs, ys) → the sets of unbroken parallel lines they make: [{ ux, uy, gap, c (offset) }], or null. */
export function lineFamilies(segs, xs, ys) {
  const groups = [];
  for (const s of segs) {
    let a = Math.atan2(s[3] - s[1], s[2] - s[0]);
    a = ((a % Math.PI) + Math.PI) % Math.PI;
    let g = groups.find((q) => Math.min(Math.abs(q.a - a), Math.PI - Math.abs(q.a - a)) < 0.01);
    if (!g) { if (groups.length >= 2) return null; groups.push(g = { a, list: [] }); }
    g.list.push(s);
  }
  const big = Math.max(xs, ys), out = [];
  for (const g of groups) {
    const ux = Math.cos(g.a), uy = Math.sin(g.a), nx = -uy, ny = ux;
    let P = Infinity;
    for (let i = -LATTICE; i <= LATTICE; i++) for (let j = -LATTICE; j <= LATTICE; j++) {
      const vx = i * xs, vy = j * ys, len = Math.hypot(vx, vy);
      if (len > 0 && len < P && Math.abs(vx * nx + vy * ny) <= 2e-3 * big) P = len;
    }
    if (!Number.isFinite(P)) return null;   // the lines never meet their own copies
    const a = Math.abs(nx * xs), b = Math.abs(ny * ys), step = a <= 2e-3 * big ? b : b <= 2e-3 * big ? a : commonStep(a, b, 4e-3 * big);
    if (!(step > big / 200)) return null;
    const tol = 0.02 * step, mod = (v) => ((v % step) + step) % step, apart = (p, q) => { const d = mod(p - q); return Math.min(d, step - d); };
    const rows = [];   // one entry per distinct line offset within a step
    for (const s of g.list) {
      const o = (s[0] + s[2]) / 2 * nx + (s[1] + s[3]) / 2 * ny;
      let r = rows.find((q) => apart(q.o, o) <= tol);
      if (!r) { if (rows.length >= 16) return null; rows.push(r = { o: mod(o), list: [] }); }
      r.list.push(s);
    }
    for (const r of rows) {   // unbroken: the copies cover one whole period along the line
      const spans = [];
      for (const s of r.list) {
        const o = (s[0] + s[2]) / 2 * nx + (s[1] + s[3]) / 2 * ny, t0 = s[0] * ux + s[1] * uy, t1 = s[2] * ux + s[3] * uy;
        for (let i = -LATTICE; i <= LATTICE; i++) for (let j = -LATTICE; j <= LATTICE; j++) {
          if (Math.abs(o + i * xs * nx + j * ys * ny - r.o) > tol) continue;
          const dt = i * xs * ux + j * ys * uy, lo = Math.min(t0, t1) + dt, hi = Math.max(t0, t1) + dt;
          if (hi > -tol && lo < P + tol) spans.push([lo, hi]);
        }
      }
      spans.sort((p, q) => p[0] - q[0]);
      let reach = 0;
      for (const [lo, hi] of spans) { if (lo > reach + tol) break; reach = Math.max(reach, hi); }
      if (reach < P - tol) return null;   // a dashed or broken line
    }
    const os = rows.map((r) => r.o).sort((p, q) => p - q), gap = step / os.length;
    if (os.some((v, i) => i && Math.abs(v - os[i - 1] - gap) > 0.04 * gap)) return null;   // uneven spacing
    out.push({ ux, uy, gap, c: os[0] });
  }
  return out.length ? out : null;
}

const MAX_CELL_MARKS = 400;
/** What a tiling cell that is not a set of straight lines holds: its marks as short segments (curves flattened), and their kind. */
function cellMarks(OPS, ir, box) {
  const fn = ir?.fnArray, args = ir?.argsArray;
  if (!fn || !args || fn.length > MAX_CELL_OPS) return null;
  let ctm = [1, 0, 0, 1, 0, 0], color = null, fillColor = null, lw = 1;
  const stack = [], marks = [];   // one per subpath: { pts, filled, curved, closed }
  let picture = false;
  const [bx0, by0, bx1, by1] = box, size = Math.max(bx1 - bx0, by1 - by0) || 1;
  for (let i = 0; i < fn.length && marks.length < MAX_CELL_MARKS; i++) {
    const f = fn[i], a = args[i];
    if (f === OPS.save) stack.push(ctm);
    else if (f === OPS.restore) ctm = stack.pop() || ctm;
    else if (f === OPS.transform && a?.length >= 6) ctm = mul(ctm, Array.from(a));
    else if (f === OPS.setStrokeRGBColor) color = colorOf(a) || color;
    else if (f === OPS.setFillRGBColor) fillColor = colorOf(a) || fillColor;
    else if (f === OPS.setLineWidth) lw = Number.isFinite(+a?.[0]) ? +a[0] : lw;
    else if (f === OPS.paintImageXObject || f === OPS.paintInlineImageXObject || f === OPS.paintImageMaskXObject || f === OPS.paintJpegXObject) {
      // a small picture in the cell reads as a dot; one that covers the cell stays a picture
      if (Math.sqrt(Math.abs(ctm[0] * ctm[3] - ctm[1] * ctm[2])) <= size * 0.6) marks.push({ pts: [], dot: true, c: [(ctm[0] + ctm[2]) / 2 + ctm[4], (ctm[1] + ctm[3]) / 2 + ctm[5]] });
      else picture = true;
    }
    else if (f === OPS.constructPath) {
      const op = a?.[0], d = a?.[1]?.[0];
      if (op === OPS.endPath || !d) continue;
      const filled = op !== OPS.stroke && op !== OPS.closeStroke;
      for (const sub of subpaths(d, ctm)) {
        if (marks.length >= MAX_CELL_MARKS) break;
        const pts = [];
        let px = 0, py = 0, curved = false;
        for (const o of sub.ops) {
          if (o[0] === 'C') {
            curved = true;
            for (let k = 1; k <= 6; k++) { const t = k / 6, u = 1 - t; pts.push([u * u * u * px + 3 * u * u * t * o[1] + 3 * u * t * t * o[3] + t * t * t * o[5], u * u * u * py + 3 * u * u * t * o[2] + 3 * u * t * t * o[4] + t * t * t * o[6]]); }
            px = o[5]; py = o[6];
          } else { px = o[1]; py = o[2]; pts.push([px, py]); }
        }
        const closed = sub.closed || op === OPS.closeStroke || (filled && pts.length > 2);
        const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
        const w = pts.length ? Math.max(...xs) - Math.min(...xs) : 0, h = pts.length ? Math.max(...ys) - Math.min(...ys) : 0;
        // a dot: a small blob (filled or a closed outline), or a stroke no longer than it is wide
        const dot = pts.length > 0 && Math.max(w, h) <= size * 0.45 && (filled || closed || Math.max(w, h) <= lw * 1.5 + 1e-9);
        if (pts.length) marks.push({ pts, closed, curved, dot, c: [(Math.max(...xs) + Math.min(...xs)) / 2, (Math.max(...ys) + Math.min(...ys)) / 2] });
      }
    }
  }
  if (!marks.length) return picture ? { marks: 'picture', box } : null;
  const dots = marks.every((m) => m.dot);
  const segs = [];
  if (!dots) for (const m of marks) {
    for (let k = 1; k < m.pts.length; k++) segs.push([...m.pts[k - 1], ...m.pts[k]]);
    if (m.closed && m.pts.length > 2) segs.push([...m.pts[m.pts.length - 1], ...m.pts[0]]);
    if (segs.length > MAX_CELL_SEGS) break;
  }
  return { marks: dots ? 'dots' : marks.some((m) => m.curved) ? 'curves' : 'lines', box, ...(dots ? { at: marks.slice(0, 16).map((m) => m.c) } : { segs: segs.slice(0, MAX_CELL_SEGS) }), color: fillColor || color };
}

/** pdf.js's shading IR ['RadialAxial', kind, bbox, stops, p0, p1, r0, r1] through `m` (shading space → page) → { kind, p0, p1, r0, r1, stops } or null. */
export function shadingOf(ir, m) {
  if (!Array.isArray(ir) || ir[0] !== 'RadialAxial') return null;
  const [, kind, , raw, a, b, ra, rb] = ir;
  const stops = (Array.isArray(raw) ? raw : []).slice(0, 512).filter((x) => Number.isFinite(+x?.[0]) && /^#[0-9a-f]{6}$/i.test(x[1])).map((x) => [Math.max(0, Math.min(1, +x[0])), x[1].toLowerCase()]);
  if (stops.length < 2 || !a || !b) return null;
  const P = (p) => [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]];
  const p0 = P(a), p1 = P(b), k = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));
  if (![...p0, ...p1, k].every(Number.isFinite)) return null;
  return { kind: kind === 'radial' ? 'radial' : 'axial', p0, p1, r0: (+ra || 0) * k, r1: (+rb || 0) * k, stops };
}
/** A page object pdf.js has sent (by id), or null; never waits more than two seconds. */
function pageObj(page, id) {
  if (typeof id !== 'string') return Promise.resolve(null);
  const from = id.startsWith('g_') ? page.commonObjs : page.objs;
  if (!from?.get) return Promise.resolve(null);
  return new Promise((done) => {
    const timer = setTimeout(() => done(null), 2000);
    try { from.get(id, (v) => { clearTimeout(timer); done(v); }); } catch { clearTimeout(timer); done(null); }
  });
}
/** The part of the page the clips let through, as one outline (page points). */
function clipRegion(clips, w, h) {
  let region = [[0, 0], [w, 0], [w, h], [0, h]];
  for (const c of clips) {
    if (c.pts.length < 3) return [];
    if (c.convex) region = cutTo(region, c.pts);
    else if (isConvex(region)) region = cutTo(c.pts, region);
    else region = c.pts;
    if (region.length < 3) return [];
  }
  return region;
}

/** pdf.js's pattern argument of setFillColorN, with `base` = the matrix of the content that names it → { pattern, color }. */
function readPattern(OPS, a, base, budget) {
  if (a?.[0] !== 'TilingPattern') return { pattern: { families: null, step: 0 }, color: null };   // a gradient
  const [, color, ir, matrix, bbox, xstep, ystep, paintType] = a;
  const M = matrix?.length >= 6 ? mul(base, Array.from(matrix)) : base;
  const xs = Math.abs(+xstep), ys = Math.abs(+ystep), det = M[0] * M[3] - M[1] * M[2];
  const step = Math.max(xs, ys) * Math.sqrt(Math.abs(det)) || 0;
  const none = { pattern: { families: null, step }, color: null };
  if (!(xs > 0) || !(ys > 0) || !(Math.abs(det) > 0) || !bbox || bbox.length < 4) return none;
  const box = [Math.min(bbox[0], bbox[2]), Math.min(bbox[1], bbox[3]), Math.max(bbox[0], bbox[2]), Math.max(bbox[1], bbox[3])];
  const cell = budget.segs > 0 ? cellSegments(OPS, ir, box) : null;
  if (cell) budget.segs -= cell.segs.length;
  const fam = cell && lineFamilies(cell.segs, xs, ys);
  if (!fam) {
    const marks = budget.marks > 0 ? cellMarks(OPS, ir, box) : null;
    if (!marks) return none;
    budget.marks -= marks.segs?.length || marks.at?.length || 1;
    const { color: own, ...rest } = marks;
    return { pattern: { families: null, step, cell: { ...rest, m: M, xs, ys } }, color: paintType === 2 ? colorOf(color) : own || null };
  }
  const families = fam.map((f) => {
    const vx = M[0] * f.ux + M[2] * f.uy, vy = M[1] * f.ux + M[3] * f.uy, len = Math.hypot(vx, vy);
    const x = -f.uy * f.c, y = f.ux * f.c;
    return { dx: vx / len, dy: vy / len, gap: f.gap * Math.abs(det) / len, ox: M[0] * x + M[2] * y + M[4], oy: M[1] * x + M[3] * y + M[5] };
  });
  return { pattern: { families }, color: paintType === 2 ? colorOf(color) : cell.color };
}

/** The page's vector shapes and text, in displayed-page points. */
export async function extractPage(pdfjs, page, { maxShapes = MAX_SHAPES, maxTexts = MAX_TEXTS, isVisible = null } = {}) {
  const OPS = pdfjs.OPS, view = page.view, rot = page.rotate || 0;
  const [w, h] = displaySize(view, rot), V = viewMatrix(view, rot);
  const ops = await page.getOperatorList();
  const fn = ops.fnArray, args = ops.argsArray;
  const shapes = [];
  let ctm = V, lw = 1, sc = '#000000', fc = '#000000', dash = null, images = 0, truncated = false;
  const pics = [], masks = [];   // pictures (not stencil masks) with the matrix that draws their unit square on the page (MW.376)
  let clips = [], pendingClip = false, pat = null, base = V;
  const budget = { segs: MAX_PATTERN_SEGS, marks: MAX_PATTERN_SEGS };
  const stack = [];
  const mc = [];   // marked content: true while that level is switched off (a layer of the PDF)
  let off = 0;
  const scaleOf = (m) => Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) || 1;
  const IMG = new Set([OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintImageMaskXObject, OPS.paintImageXObjectRepeat, OPS.paintImageMaskXObjectRepeat, OPS.paintJpegXObject].filter((x) => x !== undefined));
  const PAINT = {
    [OPS.stroke]: { s: 1 }, [OPS.closeStroke]: { s: 1, z: 1 }, [OPS.fill]: { f: 1 }, [OPS.eoFill]: { f: 1, eo: 1 },
    [OPS.fillStroke]: { f: 1, s: 1 }, [OPS.eoFillStroke]: { f: 1, s: 1, eo: 1 }, [OPS.closeFillStroke]: { f: 1, s: 1, z: 1 }, [OPS.closeEOFillStroke]: { f: 1, s: 1, eo: 1, z: 1 },
  };
  for (let i = 0; i < fn.length; i++) {
    const f = fn[i], a = args[i];
    if (f === OPS.save) stack.push({ ctm, lw, sc, fc, dash, clips, pat, base });
    else if (f === OPS.restore) { const s = stack.pop(); if (s) ({ ctm, lw, sc, fc, dash, clips, pat, base } = s); }
    else if (f === OPS.transform && a && a.length >= 6) ctm = mul(ctm, Array.from(a));
    else if (f === OPS.paintFormXObjectBegin) {
      stack.push({ ctm, lw, sc, fc, dash, clips, pat, base });
      if (a && a[0] && a[0].length >= 6) ctm = mul(ctm, Array.from(a[0]));
      base = ctm;
      const b = a?.[1];   // a form is cut to its box
      if (b && b.length >= 4 && clips.length < MAX_CLIPS) {
        const pts = [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]].map(([x, y]) => [ctm[0] * x + ctm[2] * y + ctm[4], ctm[1] * x + ctm[3] * y + ctm[5]]);
        if (pts.flat().every(Number.isFinite) && Math.abs(area2(pts)) > 0) clips = clips.concat({ pts, convex: true, approx: false });
      }
    }
    else if (f === OPS.paintFormXObjectEnd) { const s = stack.pop(); if (s) ({ ctm, lw, sc, fc, dash, clips, pat, base } = s); }
    else if (f === OPS.clip || f === OPS.eoClip) pendingClip = true;   // the path that follows becomes the clip
    else if (f === OPS.setFillColorN) {
      if (a?.[0] === 'Shading') {
        const s = shadingOf(await pageObj(page, a[1]), a[2]?.length >= 6 ? mul(base, Array.from(a[2])) : base);
        pat = { pattern: { families: null, step: 0, ...(s ? { shading: s } : {}) }, color: s ? s.stops[0][1] : null };
      } else pat = readPattern(OPS, a, base, budget);
    } else if (f === OPS.shadingFill) {
      if (off) continue;
      const s = shadingOf(await pageObj(page, a?.[0]), ctm), region = s ? clipRegion(clips, w, h) : [];
      if (!s || region.length < 3) continue;
      if (shapes.length >= maxShapes) { truncated = true; continue; }
      shapes.push({ stroke: null, fill: s.stops[0][1], eo: false, lw: 0, shade: 'sh', pattern: { families: null, step: 0, shading: s }, subs: [{ closed: true, ops: region.map(([x, y], k) => [k ? 'L' : 'M', x, y]) }] });
    }
    else if (f === OPS.setDash) { const d = Array.isArray(a?.[0]) || ArrayBuffer.isView(a?.[0]) ? Array.from(a[0]).map(Number) : []; dash = d.length && d.every((v) => Number.isFinite(v) && v >= 0) && d.reduce((x, y) => x + y, 0) > 0 ? d : null; }
    else if (f === OPS.setLineWidth) lw = Number.isFinite(+a?.[0]) ? +a[0] : 1;
    else if (f === OPS.setStrokeRGBColor) sc = colorOf(a) || sc;
    else if (f === OPS.setFillRGBColor) { fc = colorOf(a) || fc; pat = null; }
    else if (f === OPS.beginMarkedContentProps || f === OPS.beginMarkedContent) {
      let hide = false;
      if (isVisible && f === OPS.beginMarkedContentProps && a?.[0] === 'OC' && a[1] && typeof a[1] === 'object') { try { hide = isVisible(a[1]) === false; } catch { hide = false; } }
      mc.push(hide); if (hide) off++;
    } else if (f === OPS.endMarkedContent) { if (mc.pop()) off--; }
    else if (IMG.has(f)) {
      if (off) continue;
      images++;
      const stencil = f === OPS.paintImageMaskXObject || f === OPS.paintImageMaskXObjectRepeat;
      if (stencil) masks.push(1);
      else if (pics.length < MAX_PICS) { const repeat = f === OPS.paintImageXObjectRepeat; pics.push({ m: ctm.slice(), ref: a?.[0], repeat, clips }); }
    }
    else if (f === OPS.constructPath) {
      const clipNext = pendingClip; pendingClip = false;
      const kind = PAINT[a?.[0]];
      const d = a?.[1]?.[0];
      const readable = d && typeof d.length === 'number';
      if (!off && kind && readable) {   // else: endPath (a clip or nothing drawn), or a shape this reader cannot follow
        if (shapes.length >= maxShapes) truncated = true;
        else {
          const subs = subpaths(d, ctm);
          if (subs.length) {
            if (kind.z) for (const s of subs) s.closed = true;
            const sk = scaleOf(ctm);
            shapes.push({ stroke: kind.s ? sc : null, fill: kind.f ? (pat?.color || fc) : null, eo: !!kind.eo, lw: lw * sk, ...(kind.f && pat ? { pattern: pat.pattern } : {}), ...(kind.s && dash ? { dash: dash.map((v) => v * sk) } : {}), subs });
          }
        }
      }
      // the clip takes effect after the path is painted; content of a switched-off layer still clips
      if (clipNext && clips.length < MAX_CLIPS) clips = clips.concat(clipOutline(readable ? subpaths(d, ctm) : []));
    }
  }
  // text (pdf.js lays glyph runs out; positions are the baseline start in user space)
  const texts = [];
  try {
    const tc = await page.getTextContent();
    for (const it of tc.items) {
      if (texts.length >= maxTexts) { truncated = true; break; }
      if (!it || typeof it.str !== 'string' || !it.str.trim() || !it.transform || it.transform.length < 6) continue;
      const t = it.transform, m = V;
      const x = m[0] * t[4] + m[2] * t[5] + m[4], y = m[1] * t[4] + m[3] * t[5] + m[5];
      const vx = m[0] * t[0] + m[2] * t[1], vy = m[1] * t[0] + m[3] * t[1];   // the text's x axis, displayed
      const hh = Math.hypot(m[0] * t[2] + m[2] * t[3], m[1] * t[2] + m[3] * t[3]);
      if (![x, y, vx, vy, hh].every(Number.isFinite) || !(hh > 0)) continue;
      texts.push({ s: it.str.slice(0, 1000), ...(fontOf(tc.styles, it.fontName) ? { font: fontOf(tc.styles, it.fontName) } : {}), x, y, h: hh, rot: Math.atan2(vy, vx), w: Number.isFinite(it.width) ? Math.abs(it.width) * Math.hypot(m[0], m[1]) : 0 });
    }
  } catch { /* a page without readable text: shapes only */ }
  // the pictures' pixels (what pdf.js decoded): RGB, with an alpha plane when there is one; a browser's ImageBitmap is carried as it is
  const pictures = [];
  let picSkipped = masks.length;
  for (const p of pics) {
    const cut = p.clips.length && p.m.every(Number.isFinite) ? clipPicture(p.m, p.clips) : null;
    if (cut === 'hidden') { picSkipped++; continue; }
    const clip = cut ? { clip: cut.pts, ...(cut.approx ? { clipApprox: true } : {}) } : {};
    let o = p.ref && typeof p.ref === 'object' ? p.ref : null;
    if (!o && typeof p.ref === 'string') { try { o = page.objs.has(p.ref) ? page.objs.get(p.ref) : (page.commonObjs.has(p.ref) ? page.commonObjs.get(p.ref) : null); } catch { o = null; } }
    const m = p.m, iw = o && (o.width || o.bitmap?.width), ih = o && (o.height || o.bitmap?.height);
    if (!o || !(iw > 0) || !(ih > 0) || iw * ih > MAX_PIC_PIXELS || !m.every(Number.isFinite) || p.repeat) { picSkipped++; continue; }
    if (o.bitmap) { pictures.push({ m, w: iw, h: ih, bitmap: o.bitmap, ...clip }); continue; }
    const d = o.data, n = iw * ih;
    if (!d || !(d.length >= (o.kind === 1 ? Math.ceil(iw / 8) * ih : n * (o.kind === 3 ? 4 : 3)))) { picSkipped++; continue; }
    const rgb = new Uint8Array(n * 3);
    let alpha = null;
    if (o.kind === 1) { const rb = Math.ceil(iw / 8); for (let y = 0, k = 0; y < ih; y++) for (let x = 0; x < iw; x++, k++) { const v = d[y * rb + (x >> 3)] & (0x80 >> (x & 7)) ? 255 : 0; rgb[k * 3] = rgb[k * 3 + 1] = rgb[k * 3 + 2] = v; } }
    else if (o.kind === 2) rgb.set(d.subarray ? d.subarray(0, n * 3) : d.slice(0, n * 3));
    else if (o.kind === 3) { alpha = new Uint8Array(n); let any = false; for (let k = 0; k < n; k++) { rgb[k * 3] = d[k * 4]; rgb[k * 3 + 1] = d[k * 4 + 1]; rgb[k * 3 + 2] = d[k * 4 + 2]; alpha[k] = d[k * 4 + 3]; if (alpha[k] !== 255) any = true; } if (!any) alpha = null; }
    else { picSkipped++; continue; }
    pictures.push({ m, w: iw, h: ih, rgb, ...(alpha ? { alpha } : {}), ...clip });
  }
  return { w, h, shapes, texts, images, pictures, picSkipped, truncated };
}

const CURVE_STEPS = 8;
/** The page's lines flattened for snapping: segments [x1,y1,x2,y2,…] and, per segment, 0 straight / 1 chord of a curve (2 first, 4 last). */
export function segmentsOf(pageVec, { maxSegs = 400000 } = {}) {
  let segs = new Float64Array(4096), curve = new Uint8Array(1024), n = 0;
  const push = (ax, ay, bx, by, fl) => {
    if (n >= maxSegs || (ax === bx && ay === by)) return;
    if (n * 4 >= segs.length) { const g = new Float64Array(segs.length * 2); g.set(segs); segs = g; const c2 = new Uint8Array(segs.length / 4); c2.set(curve); curve = c2; }
    segs[n * 4] = ax; segs[n * 4 + 1] = ay; segs[n * 4 + 2] = bx; segs[n * 4 + 3] = by; curve[n] = fl; n++;
  };
  for (const sh of pageVec.shapes) {
    if (sh.shade) continue;   // an area shaded by `sh` has no drawn line to snap to
    for (const sub of sh.subs) {
      let px = 0, py = 0, sx = 0, sy = 0;
      for (const o of sub.ops) {
        if (o[0] === 'M') { px = sx = o[1]; py = sy = o[2]; }
        else if (o[0] === 'L') { push(px, py, o[1], o[2], 0); px = o[1]; py = o[2]; }
        else {
          let lx = px, ly = py;
          for (let s = 1; s <= CURVE_STEPS; s++) {
            const t = s / CURVE_STEPS, u = 1 - t;
            const x = s === CURVE_STEPS ? o[5] : u * u * u * px + 3 * u * u * t * o[1] + 3 * u * t * t * o[3] + t * t * t * o[5];
            const y = s === CURVE_STEPS ? o[6] : u * u * u * py + 3 * u * u * t * o[2] + 3 * u * t * t * o[4] + t * t * t * o[6];
            push(lx, ly, x, y, 1 | (s === 1 ? 2 : 0) | (s === CURVE_STEPS ? 4 : 0)); lx = x; ly = y;
          }
          px = o[5]; py = o[6];
        }
      }
      if (sub.closed) push(px, py, sx, sy, 0);
    }
  }
  return { segs: segs.subarray(0, n * 4), curve: curve.subarray(0, n), n };
}

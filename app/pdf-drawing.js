/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — geometry and file-format code; errors are codes (pdfd.err.*), the words are the host's. */
/**
 * pdf-drawing.js — a vector PDF page as a drawing placed in the model (MW.450). DOM-free, no model imports. Our own design:
 * the page's shapes (pdf-vector.js extractPage) become line work grouped by layer key (colour + pen class), kept as a small
 * binary-safe JSON file beside the model; Check alignment fits the drawing to the model from point pairs.
 * Units: page points in, plan mm out through `mmPerPt`. Anticlockwise degrees. y up.
 *
 *   drawingFromPage(page, { maxSegs, flat }) → { w, h, layers: [{ key, color, pen, segs: number[] }], n, over }   code 'pdfd.err.limit' when n > maxSegs
 *   penClass(lwPt) → 'fine' | 'medium' | 'heavy'
 *   scaleFromRatio(ratio, unitMm = 25.4 / 72) → mmPerPt      "1:100" typed as on the page: 1 pt on paper = ratio × (25.4/72) mm
 *   packDrawing(d) → Uint8Array · unpackDrawing(bytes) → d | null     the store round trip
 *   segmentsFlat(d, hiddenKeys) → Float64Array [x1,y1,x2,y2,…] for the snap index
 *   fitFromPairs(pairs) → { ok, dx, dy, turn, scale, residuals[], rms, max }   pairs: [{ from: [x, y] (on the drawing, plan mm as placed), to: [x, y] (in the model) }]
 *   applyFit(pt, fit) → [x, y] the point after the fit (scale and turn about the origin, then move)
 *   toPlan(segs, m) · placementAfter(pic, fit) · unmatchedItems(items, segs, tol)   (MW.450 UI: pixels to plan mm, the picture's placement after Fit, a wall matched by its centre or a face)
 *   unmatched(modelLines, segs, tol) → indexes of model lines [{ a, b }] with no parallel drawing segment within tol
 */
export const LIMIT_SEGS = 200000;
const refuse = (key) => { throw Object.assign(new Error(key), { key }); };
const r3 = (v) => Math.round(v * 1000) / 1000;

export const penClass = (lw) => (lw < 0.35 ? 'fine' : lw < 1 ? 'medium' : 'heavy');

export function scaleFromRatio(ratio, unitMm = 25.4 / 72) {
  const r = Number(ratio);
  if (!(r > 0) || !(unitMm > 0)) refuse('pdfd.err.scale');
  return unitMm * r;
}

const CURVE_STEPS = 8;
/** page: pdf-vector.js extractPage result (optionally with layer names in shape.layer). `flat` is the curve flattening step count. */
export function drawingFromPage(page, { maxSegs = LIMIT_SEGS, flat = CURVE_STEPS, down = false } = {}) {
  const Y = down ? (v) => page.h - v : (v) => v;   // down: y runs down from the page's top, as a picture's pixels do
  const by = new Map();
  let n = 0, over = false;
  const push = (sh, ax, ay, bx, by_) => {
    if (ax === bx && ay === by_) return;
    n++;
    if (over || n > maxSegs) { over = true; return; }
    const color = sh.stroke || sh.fill || '#000000', pen = sh.stroke ? penClass(sh.lw) : 'fine', key = (sh.layer ? sh.layer + '|' : '') + color + '|' + pen;
    let L = by.get(key);
    if (!L) by.set(key, (L = { key, layer: sh.layer || '', color, pen, segs: [] }));
    L.segs.push(r3(ax), r3(Y(ay)), r3(bx), r3(Y(by_)));
  };
  for (const sh of page.shapes || []) {
    if (sh.shade) continue;   // a shaded area has no drawn line
    for (const sub of sh.subs) {
      let px = 0, py = 0, sx = 0, sy = 0;
      for (const o of sub.ops) {
        if (o[0] === 'M') { px = sx = o[1]; py = sy = o[2]; }
        else if (o[0] === 'L') { push(sh, px, py, o[1], o[2]); px = o[1]; py = o[2]; }
        else {
          let lx = px, ly = py;
          for (let s = 1; s <= flat; s++) {
            const t = s / flat, u = 1 - t;
            const x = s === flat ? o[5] : u * u * u * px + 3 * u * u * t * o[1] + 3 * u * t * t * o[3] + t * t * t * o[5];
            const y = s === flat ? o[6] : u * u * u * py + 3 * u * u * t * o[2] + 3 * u * t * t * o[4] + t * t * t * o[6];
            push(sh, lx, ly, x, y); lx = x; ly = y;
          }
          px = o[5]; py = o[6];
        }
      }
      if (sub.closed) push(sh, px, py, sx, sy);
    }
  }
  if (over) return { w: page.w, h: page.h, layers: [], n, over: true, code: 'pdfd.err.limit' };
  return { w: page.w, h: page.h, layers: [...by.values()], n, over: false };
}

export const packDrawing = (d) => new TextEncoder().encode(JSON.stringify({ v: 1, w: d.w, h: d.h, layers: d.layers.map((l) => ({ k: l.key, l: l.layer, c: l.color, p: l.pen, s: l.segs })) }));
export function unpackDrawing(bytes) {
  try {
    const j = JSON.parse(new TextDecoder().decode(bytes));
    if (j?.v !== 1 || !Array.isArray(j.layers) || !(j.w > 0) || !(j.h > 0)) return null;
    const layers = j.layers.map((l) => ({ key: String(l.k), layer: String(l.l || ''), color: String(l.c), pen: String(l.p), segs: l.s }));
    if (layers.some((l) => !Array.isArray(l.segs) || l.segs.length % 4 || l.segs.some((v) => !Number.isFinite(v)))) return null;
    return { w: j.w, h: j.h, layers, n: layers.reduce((s, l) => s + l.segs.length / 4, 0), over: false };
  } catch (e) { return null; }
}

export function segmentsFlat(d, hidden = []) {
  const off = new Set(hidden), parts = d.layers.filter((l) => !off.has(l.key));
  const out = new Float64Array(parts.reduce((s, l) => s + l.segs.length, 0));
  let o = 0;
  for (const l of parts) { out.set(l.segs, o); o += l.segs.length; }
  return out;
}

/** Least-squares similarity (scale s, turn θ, move) taking each `from` to its `to`; the residual is the distance left at each pair. */
export function fitFromPairs(pairs) {
  if (!Array.isArray(pairs) || pairs.length < 2) return { ok: false, code: 'pdfd.err.pairs' };
  const n = pairs.length;
  let fx = 0, fy = 0, tx = 0, ty = 0;
  for (const p of pairs) { fx += p.from[0]; fy += p.from[1]; tx += p.to[0]; ty += p.to[1]; }
  fx /= n; fy /= n; tx /= n; ty /= n;
  let a = 0, b = 0, d = 0;   // complex least squares: to' = z·from', z = a + bi
  for (const p of pairs) {
    const ux = p.from[0] - fx, uy = p.from[1] - fy, vx = p.to[0] - tx, vy = p.to[1] - ty;
    a += ux * vx + uy * vy; b += ux * vy - uy * vx; d += ux * ux + uy * uy;
  }
  if (!(d > 1e-12)) return { ok: false, code: 'pdfd.err.same' };
  const zr = a / d, zi = b / d, scale = Math.hypot(zr, zi), turn = Math.atan2(zi, zr) * 180 / Math.PI;
  const dx = tx - (zr * fx - zi * fy), dy = ty - (zi * fx + zr * fy);
  const fit = { ok: true, dx, dy, turn, scale, zr, zi };
  fit.residuals = pairs.map((p) => { const q = applyFit(p.from, fit); return Math.hypot(q[0] - p.to[0], q[1] - p.to[1]); });
  fit.max = Math.max(...fit.residuals);
  fit.rms = Math.sqrt(fit.residuals.reduce((s, v) => s + v * v, 0) / n);
  return fit;
}
export const applyFit = (pt, f) => [f.zr * pt[0] - f.zi * pt[1] + f.dx, f.zi * pt[0] + f.zr * pt[1] + f.dy];

/** Model lines [{ a: [x,y], b: [x,y] }] with no drawing segment parallel (within angTol degrees) and within tol (mm) along the whole line: indexes. */
export function unmatched(lines, segs, tol = 20, angTol = 2) {
  const out = [], ca = Math.cos(angTol * Math.PI / 180);
  lines.forEach((ln, i) => {
    const dx = ln.b[0] - ln.a[0], dy = ln.b[1] - ln.a[1], len = Math.hypot(dx, dy);
    if (!(len > 0)) return;
    const ux = dx / len, uy = dy / len;
    let found = false;
    for (let s = 0; s + 3 < segs.length && !found; s += 4) {
      const sx = segs[s + 2] - segs[s], sy = segs[s + 3] - segs[s + 1], sl = Math.hypot(sx, sy);
      if (!(sl > 0) || Math.abs(sx * ux + sy * uy) / sl < ca) continue;
      const d1 = Math.abs((segs[s] - ln.a[0]) * uy - (segs[s + 1] - ln.a[1]) * ux), d2 = Math.abs((segs[s + 2] - ln.a[0]) * uy - (segs[s + 3] - ln.a[1]) * ux);
      if (d1 > tol || d2 > tol) continue;
      const t1 = (segs[s] - ln.a[0]) * ux + (segs[s + 1] - ln.a[1]) * uy, t2 = (segs[s + 2] - ln.a[0]) * ux + (segs[s + 3] - ln.a[1]) * uy;
      if (Math.max(t1, t2) >= -tol && Math.min(t1, t2) <= len + tol) found = true;   // it lies along the line's extent
    }
    if (!found) out.push(i);
  });
  return out;
}

/** Drawing segments (flat x1,y1,x2,y2…, picture pixels) → plan mm through a picture.js matrix [a, b, c, d, e, f]. */
export function toPlan(segs, m) {
  const out = new Float64Array(segs.length);
  for (let i = 0; i < segs.length; i += 2) { const x = segs[i], y = segs[i + 1]; out[i] = m[0] * x + m[2] * y + m[4]; out[i + 1] = m[1] * x + m[3] * y + m[5]; }
  return out;
}
/** The placement after a fit (picture.js: centre x y, mmPerPx, angle in degrees): the fit is a similarity of the plan, so the centre moves with it. */
export function placementAfter(pic, fit) {
  const c = applyFit([pic.x, pic.y], fit);
  return { x: Math.round(c[0] * 1e6) / 1e6, y: Math.round(c[1] * 1e6) / 1e6, mmPerPx: Math.round(pic.mmPerPx * fit.scale * 1e6) / 1e6, angle: ((pic.angle + fit.turn) % 360 + 360) % 360, scaled: true };
}
/** Items [{ lines: [{ a, b }], both?: [{ a, b }, { a, b }] }]: an item is matched when ANY of its `lines` has a parallel drawing segment within tol, or when EVERY line of `both` has one
 *  (a wall: its centre line, or both its faces: one face alone can land on a line by chance). → indexes of items with no match. */
export function unmatchedItems(items, segs, tol = 20, angTol = 2) {
  const flat = [], where = [];
  items.forEach((it, i) => { (it.lines || []).forEach((l) => { flat.push(l); where.push([i, 'any']); }); (it.both || []).forEach((l) => { flat.push(l); where.push([i, 'both']); }); });
  const bad = new Set(unmatched(flat, segs, tol, angTol)), anyOk = new Set(), bothBad = new Set();
  flat.forEach((_, j) => { const [i, k] = where[j]; if (k === 'any' && !bad.has(j)) anyOk.add(i); if (k === 'both' && bad.has(j)) bothBad.add(i); });
  return items.map((_, i) => i).filter((i) => !anyOk.has(i) && !((items[i].both || []).length && !bothBad.has(i)));
}

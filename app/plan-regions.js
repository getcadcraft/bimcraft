/* SPDX-License-Identifier: Apache-2.0 */
/**
 * plan-regions.js — plan regions (MW.685): an outline drawn on a floor plan that has its own view range inside it. No DOM:
 * bin/test-bimcraft.mjs --plan-regions runs it in Node. Plan millimetres (the storey's own axes, as model-plan.js).
 *
 *   A region: { id, pts: [[x, y]…], cut, top (0 = the level's height), bottom, depth }, kept with the view (views-model.js).
 *   cleanRegions(list) → the valid ones, rounded (a bad entry is left out)     parseRegions(text) / serializeRegions(list)
 *   regionProblem(region, levelHeight) → null | 'few' | 'small' | 'cross' | 'order'
 *   regionsOverlap(a, b) → the two outlines share area
 *   clipSegments(flat, poly, keepIn) → flat segments inside (or outside) the outline; on the outline counts as inside
 *   booleanLoops(loops, poly, 'and' | 'sub') → loops of (the even-odd area of `loops`) ∩ or − the outline
 *   mergeRegionScenes(base, [{ pts, scene }]) → the plan's scene: the base outside every region, each region's scene inside
 *     its own outline; where two overlap the one drawn last wins. Walls, door and window symbols, cut elements, what is
 *     below and above, and walls running through are cut to the outlines; rooms, dimensions, grids and notes are the base's.
 */
export const MIN_AREA = 1e4;   // mm²: 100 × 100 mm
const EPS = 1e-6, SNAP = 0.01;
const round = (v) => Math.round(v * 100) / 100;

export function cleanRegions(list) {
  const out = [], used = new Set();
  for (const r of Array.isArray(list) ? list.slice(0, 100) : []) {
    const pts = Array.isArray(r?.pts) ? r.pts.slice(0, 200).map((p) => [round(Number(p?.[0])), round(Number(p?.[1]))]) : [];
    const n = [r?.cut, r?.top ?? 0, r?.bottom ?? 0, r?.depth ?? 0].map(Number);
    if (pts.length < 3 || !pts.every((p) => p.every(Number.isFinite)) || !n.every(Number.isFinite) || Math.abs(area(pts)) < MIN_AREA || selfCrosses(pts)) continue;
    let id = /^r\d{1,6}$/.test(r.id) && !used.has(r.id) ? r.id : null;
    if (!id) { let i = 1; while (used.has('r' + i) || list.some((x) => x?.id === 'r' + i)) i++; id = 'r' + i; }
    used.add(id);
    out.push({ id, pts, cut: n[0], top: Math.max(0, n[1]), bottom: n[2], depth: Math.max(0, n[3]) });
  }
  return out;
}
export function parseRegions(text) { try { return cleanRegions(JSON.parse(String(text || '[]'))); } catch (e) { return []; } }
export const serializeRegions = (list) => JSON.stringify(cleanRegions(list));

export function regionProblem(r, levelHeight = 1e9) {
  if (!(r?.pts?.length >= 3)) return 'few';
  if (Math.abs(area(r.pts)) < MIN_AREA) return 'small';
  if (selfCrosses(r.pts)) return 'cross';
  const top = r.top > 0 ? r.top : levelHeight;
  return r.bottom <= r.cut && r.cut <= top && r.depth >= 0 ? null : 'order';
}

export function area(p) { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a / 2; }
function selfCrosses(p) {
  const n = p.length;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    if (j === i + 1 || (i === 0 && j === n - 1)) continue;
    const a = p[i], b = p[(i + 1) % n], c = p[j], d = p[(j + 1) % n];
    const o = (u, v, w) => Math.sign((v[0] - u[0]) * (w[1] - u[1]) - (v[1] - u[1]) * (w[0] - u[0]));
    if (o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0) return true;
  }
  return false;
}
/** Even-odd across several loops. */
function parity(x, y, loops) {
  let inside = false;
  for (const p of loops) for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const a = p[i], b = p[j];
    if ((a[1] > y) !== (b[1] > y) && x < a[0] + (y - a[1]) / (b[1] - a[1]) * (b[0] - a[0])) inside = !inside;
  }
  return inside;
}
function onEdge(x, y, p) {
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length], dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
    const t = L ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L)) : 0;
    if (Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t) <= SNAP) return true;
  }
  return false;
}
export const inOutline = (x, y, poly) => onEdge(x, y, poly) || parity(x, y, [poly]);

/** Parameters 0…1 along a→b where it meets the segments of `edges` ([[c, d]…]), ends included. */
function cutsAlong(a, b, edges) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy, L = Math.sqrt(L2), ts = [0, 1];
  if (!(L > EPS)) return ts;
  for (const [c, d] of edges) {
    const ex = d[0] - c[0], ey = d[1] - c[1], den = dx * ey - dy * ex, cx = c[0] - a[0], cy = c[1] - a[1];
    if (Math.abs(den) <= 1e-9 * L * Math.hypot(ex, ey)) {   // parallel: on the same line, the other's ends split this one
      if (Math.abs(cx * dy - cy * dx) / L > SNAP) continue;
      for (const q of [c, d]) { const t = ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / L2; if (t > 0 && t < 1) ts.push(t); }
    } else {
      const t = (cx * ey - cy * ex) / den, u = (cx * dy - cy * dx) / den, tol = SNAP / (Math.hypot(ex, ey) || 1);
      if (t > 0 && t < 1 && u >= -tol && u <= 1 + tol) ts.push(t);
    }
  }
  return ts.sort((p, q) => p - q);
}
const edgesOf = (p) => p.map((a, i) => [a, p[(i + 1) % p.length]]);
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** The pieces of one segment inside (keepIn) or outside the outline, neighbouring ones joined. */
function segmentPieces(a, b, poly, keepIn) {
  const ts = cutsAlong(a, b, edgesOf(poly)), out = [];
  for (let i = 0; i + 1 < ts.length; i++) {
    if (ts[i + 1] - ts[i] < 1e-12) continue;
    const m = lerp(a, b, (ts[i] + ts[i + 1]) / 2);
    if (inOutline(m[0], m[1], poly) !== keepIn) continue;
    const last = out[out.length - 1];
    if (last && Math.abs(last[1] - ts[i]) < 1e-12) last[1] = ts[i + 1]; else out.push([ts[i], ts[i + 1]]);
  }
  return out.map(([s, t]) => [s === 0 ? a : lerp(a, b, s), t === 1 ? b : lerp(a, b, t)]);
}
export function clipSegments(flat, poly, keepIn) {
  const out = [];
  for (let i = 0; i + 3 < (flat?.length || 0); i += 4) for (const [p, q] of segmentPieces([flat[i], flat[i + 1]], [flat[i + 2], flat[i + 3]], poly, keepIn)) out.push(p[0], p[1], q[0], q[1]);
  return out;
}

/** (even-odd area of loops) ∩ outline ('and') or − outline ('sub'), as loops: outer ones counter-clockwise, holes clockwise. */
export function booleanLoops(loops, poly, op = 'and') {
  const subject = loops.filter((l) => l?.length >= 3);
  if (!subject.length) return [];
  const edges = [...subject.flatMap(edgesOf), ...edgesOf(poly)];
  const nodes = new Map();   // points within SNAP of each other are one node
  const node = (p) => {
    const i = Math.round(p[0] / (SNAP * 4)), j = Math.round(p[1] / (SNAP * 4));
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) for (const n of nodes.get((i + di) + ',' + (j + dj)) || []) if (Math.hypot(n.p[0] - p[0], n.p[1] - p[1]) <= SNAP * 2) return n;
    const n = { p, out: [] }, k = i + ',' + j;
    if (!nodes.has(k)) nodes.set(k, []);
    nodes.get(k).push(n);
    return n;
  };
  const result = (x, y) => parity(x, y, subject) && (parity(x, y, [poly]) === (op === 'and'));
  const seen = new Set(), ids = new Map(), idOf = (n) => { if (!ids.has(n)) ids.set(n, ids.size); return ids.get(n); }, kept = [];
  for (const [a, b] of edges) {
    const ts = cutsAlong(a, b, edges), dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
    if (!(L > SNAP)) continue;
    let from = node(a), t0 = 0;
    for (let i = 1; i < ts.length; i++) {
      const to = node(ts[i] === 1 ? b : lerp(a, b, ts[i]));
      if (to === from) continue;
      const key = idOf(from) < idOf(to) ? idOf(from) + ':' + idOf(to) : idOf(to) + ':' + idOf(from);
      if (!seen.has(key)) {
        seen.add(key);
        const m = lerp(a, b, (t0 + ts[i]) / 2), h = SNAP / 2, nx = -dy / L * h, ny = dx / L * h;
        const left = result(m[0] + nx, m[1] + ny), right = result(m[0] - nx, m[1] - ny);
        if (left !== right) { const e = left ? { a: from, b: to } : { a: to, b: from }; e.a.out.push(e); kept.push(e); }   // the area on its left
      }
      from = to; t0 = ts[i];
    }
  }
  const used = new Set(), out = [];
  const ang = (e) => Math.atan2(e.b.p[1] - e.a.p[1], e.b.p[0] - e.a.p[0]);
  for (const first of kept) {
    if (used.has(first)) continue;
    const pts = [];
    let e = first;
    while (e && !used.has(e)) {
      used.add(e);
      pts.push(e.a.p);
      const back = ang(e) + Math.PI;
      let best = null, turn = Infinity;
      for (const n of e.b.out) {   // where loops touch: the edge next round clockwise from the way back, so each stays simple
        if (used.has(n)) continue;
        let d = back - ang(n); while (d <= 1e-9) d += 2 * Math.PI; while (d > 2 * Math.PI) d -= 2 * Math.PI;
        if (d < turn) { turn = d; best = n; }
      }
      e = best;
    }
    const clean = dropStraight(pts);
    if (clean.length >= 3 && Math.abs(area(clean)) > 1) out.push(clean);
  }
  return out;
}
function dropStraight(p) {
  const out = p.slice();
  for (let i = out.length - 1; i >= 0 && out.length > 3; i--) {
    const a = out[(i - 1 + out.length) % out.length], b = out[i % out.length], c = out[(i + 1) % out.length];
    const ux = c[0] - a[0], uy = c[1] - a[1], L = Math.hypot(ux, uy);
    if (L > 0 && Math.abs((b[0] - a[0]) * uy - (b[1] - a[1]) * ux) / L < 1e-7 && (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]) > 0) out.splice(i, 1);
  }
  return out;
}
/** As booleanLoops, but no holes: a shape with one is split along a line through the hole (walls are filled one piece at a time). */
export function booleanPieces(polys, poly, op, depth = 0) {
  const loops = booleanLoops(polys, poly, op), hole = loops.find((l) => area(l) < 0);
  if (!hole || depth > 8) return loops;
  const x = hole.reduce((s, p) => s + p[0], 0) / hole.length, B = 1e7;
  const halves = [[[-B, -B], [x, -B], [x, B], [-B, B]], [[x, -B], [B, -B], [B, B], [x, B]]];
  return halves.flatMap((half) => booleanPieces(booleanLoops(loops, half, 'and'), [[-B, -B], [B, -B], [B, B], [-B, B]], 'and', depth + 1));
}

// ------------------------------------------------------------------------------------------- a plan scene cut to outlines
const boxOf = (pts) => { const b = [Infinity, Infinity, -Infinity, -Infinity]; for (const [x, y] of pts) { if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y; } return b; };
const meets = (a, b) => a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];
const pairs = (flat) => { const out = []; for (let i = 0; i + 1 < (flat?.length || 0); i += 2) out.push([flat[i], flat[i + 1]]); return out; };
/** Every plan point of a scene item (for its box). */
function pointsOf(it, out = []) {
  for (const p of it.pieces || (it.poly ? [it.poly] : [])) for (const q of p) out.push(q);
  for (const q of pairs(it.segs)) out.push(q);
  for (const q of it.pts || []) out.push(q);
  for (const l of it.loops || []) for (const q of pairs(l)) out.push(q);
  for (const k of ['lines', 'thin', 'dashed']) for (const l of it[k] || []) for (const q of pairs(l)) out.push(q);
  for (const a of it.arcs || []) out.push([a.c[0] - a.r, a.c[1] - a.r], [a.c[0] + a.r, a.c[1] + a.r]);
  for (const k of ['solid', 'fill']) if (Array.isArray(it[k])) for (const p of it[k]) for (const q of p) out.push(q);
  for (const x of it.texts || []) out.push(x.p);
  return out;
}

/** The parts of an arc { c, r, a0, a1 } inside (or outside) the outline, as arcs. */
function clipArc(a, poly, keepIn) {
  const at = (t) => [a.c[0] + a.r * Math.cos(t), a.c[1] + a.r * Math.sin(t)], span = a.a1 - a.a0;
  const ts = [0, 1];
  for (const [p, q] of edgesOf(poly)) {   // where the circle meets each edge
    const dx = q[0] - p[0], dy = q[1] - p[1], fx = p[0] - a.c[0], fy = p[1] - a.c[1];
    const A = dx * dx + dy * dy, B = 2 * (fx * dx + fy * dy), C = fx * fx + fy * fy - a.r * a.r, D = B * B - 4 * A * C;
    if (!(A > 0) || D < 0) continue;
    for (const u of [(-B - Math.sqrt(D)) / (2 * A), (-B + Math.sqrt(D)) / (2 * A)]) {
      if (u < 0 || u > 1 || !span) continue;
      let d = Math.atan2(fy + dy * u, fx + dx * u) - a.a0;
      const turn = 2 * Math.PI;
      if (span > 0) { d = ((d % turn) + turn) % turn; } else { d = -(((-d % turn) + turn) % turn); }
      const t = d / span;
      if (t > 0 && t < 1) ts.push(t);
    }
  }
  ts.sort((p, q) => p - q);
  const runs = [];
  for (let i = 0; i + 1 < ts.length; i++) {
    if (ts[i + 1] - ts[i] < 1e-9) continue;
    const m = at(a.a0 + span * (ts[i] + ts[i + 1]) / 2);
    if (inOutline(m[0], m[1], poly) !== keepIn) continue;
    const last = runs[runs.length - 1];
    if (last && Math.abs(last[1] - ts[i]) < 1e-9) last[1] = ts[i + 1]; else runs.push([ts[i], ts[i + 1]]);
  }
  return runs.map(([s, t]) => (s === 0 && t === 1 ? a : { ...a, a0: a.a0 + span * s, a1: a.a0 + span * t }));
}
const clipLines = (lines, poly, keepIn) => (lines || []).flatMap((l) => { const c = clipSegments(l, poly, keepIn), out = []; for (let i = 0; i < c.length; i += 4) out.push(c.slice(i, i + 4)); return out; });
const clipPath = (path, poly, keepIn) => {
  const runs = [];
  for (let i = 0; i + 1 < path.length; i++) for (const [p, q] of segmentPieces(path[i], path[i + 1], poly, keepIn)) {
    const last = runs[runs.length - 1];
    if (last && last[last.length - 1] === p) last.push(q); else runs.push([p, q]);
  }
  return runs;
};
const polyList = (polys, poly, keepIn) => (polys || []).flatMap((p) => booleanPieces([p], poly, keepIn ? 'and' : 'sub'));

function clipWall(w, poly, keepIn) {
  const pieces = polyList(w.pieces || [w.poly], poly, keepIn);
  const layers = w.layers?.map((l) => ({ ...l, polys: polyList(l.polys, poly, keepIn), hatch: clipSegments(l.hatch, poly, keepIn) }));
  const boundaries = w.boundaries?.map((b) => ({ ...b, paths: b.paths.flatMap((p) => clipPath(p, poly, keepIn)) }));
  if (!pieces.length && !layers?.some((l) => l.polys.length)) return null;
  return { ...w, pieces, ...(layers ? { layers } : {}), ...(boundaries ? { boundaries } : {}) };
}
function clipSymbol(s, poly, keepIn) {
  const drawn = ['lines', 'thin', 'dashed', 'arcs', 'solid', 'fill', 'texts'].some((k) => Array.isArray(s[k]) && s[k].length);
  if (!drawn) {   // nothing to cut (a pick area, a mark): kept on the side its middle is on
    const p = s.poly?.length ? [s.poly.reduce((n, q) => n + q[0], 0) / s.poly.length, s.poly.reduce((n, q) => n + q[1], 0) / s.poly.length] : null;
    return !p || inOutline(p[0], p[1], poly) === keepIn ? s : null;
  }
  const out = { ...s };
  let left = 0;
  for (const k of ['lines', 'thin', 'dashed']) if (s[k]) { out[k] = clipLines(s[k], poly, keepIn); left += out[k].length; }
  if (s.arcs) { out.arcs = s.arcs.flatMap((a) => clipArc(a, poly, keepIn)); left += out.arcs.length; }
  for (const k of ['solid', 'fill']) if (Array.isArray(s[k])) { out[k] = polyList(s[k], poly, keepIn); left += out[k].length; }
  if (s.texts) { out.texts = s.texts.filter((x) => inOutline(x.p[0], x.p[1], poly) === keepIn); left += out.texts.length; }
  return left ? out : null;
}
function clipCut(c, poly, keepIn) {
  const loops = booleanLoops((c.loops || []).map(pairs).map((l) => (l.length > 1 && Math.hypot(l[0][0] - l[l.length - 1][0], l[0][1] - l[l.length - 1][1]) < SNAP ? l.slice(0, -1) : l)), poly, keepIn ? 'and' : 'sub')
    .map((l) => [...l, l[0]].flatMap((p) => [p[0], p[1]]));
  const segs = Float64Array.from(clipSegments(c.segs, poly, keepIn));
  return loops.length || segs.length ? { ...c, loops, segs } : null;
}
function clipFlat(b, poly, keepIn) {
  const segs = Float64Array.from(clipSegments(b.segs, poly, keepIn));
  const pts = b.pts?.filter((q) => inOutline(q[0], q[1], poly) === keepIn);
  return segs.length || pts?.length ? { ...b, segs, ...(pts ? { pts } : {}) } : null;
}
function clipThrough(w, poly, keepIn) {
  const pieces = polyList(w.pieces, poly, keepIn);
  return pieces.length ? { ...w, pieces } : null;
}
const KINDS = { walls: clipWall, symbols: clipSymbol, cut: clipCut, below: clipFlat, above: clipFlat, through: clipThrough };

/** One list of the scene cut by a sequence of masks [{ poly, keepIn }]. */
function mask(items, clip, masks) {
  let out = items || [];
  for (const { poly, keepIn } of masks) {
    const box = boxOf(poly);
    out = out.flatMap((it) => {
      const pts = pointsOf(it);
      if (!pts.length || !meets(boxOf(pts), box)) return keepIn ? [] : [it];
      const c = clip(it, poly, keepIn);
      return c ? [c] : [];
    });
  }
  return out;
}
export function mergeRegionScenes(base, parts) {
  const scene = { ...base };
  const outside = parts.map((p) => ({ poly: p.pts, keepIn: false }));
  for (const [k, clip] of Object.entries(KINDS)) scene[k] = mask(base[k], clip, outside);
  parts.forEach((part, i) => {
    const masks = [{ poly: part.pts, keepIn: true }, ...outside.slice(i + 1)];
    for (const [k, clip] of Object.entries(KINDS)) scene[k] = scene[k].concat(mask(part.scene[k], clip, masks));
  });
  return scene;
}

export function regionsOverlap(a, b) {
  return booleanLoops([a.pts], b.pts, 'and').length > 0;
}

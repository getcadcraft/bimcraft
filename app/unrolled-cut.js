/* SPDX-License-Identifier: Apache-2.0 */
/**
 * unrolled-cut.js — "Cut along the middle" of an unrolled view: the section along the view's path, laid out flat. No DOM:
 *   node tools/bimcraft-test/unrolled-test.mjs
 * Walls are worked out from their own figures (base and top lines, layers, openings, niches), so a curved wall is measured along its
 * arc with nothing cut into chords. Floors, roofs, ceilings, beams, columns, footings and curtain wall parts are cut from their 3D
 * shape by a vertical plane along each stretch of the path (an arc in chords of at most 2 degrees), each cut mapped to its station.
 * The whole height is cut, every level.
 *
 *   cutInput(w)                     → { materials, solids: [{ guid, cls, tris (world mm), box }], beams, frame(levelId) } from the
 *                                     model, kept while it is unchanged
 *   cutDrawing(path, snap, input, { base, baseLevel, X }) → { cuts, walls, openings, low, high }
 *       cuts: as a section view's (wall-section-graphics.js cutFaceItems): { key, guid, cls, loops (outline rings, even-odd), layers:
 *       [{ polys, fill, color, fillColor, hatch, materialId }], boundaries: [], detail, scale }, in the order they are drawn
 */
import { ids, val, inv4, productTriangles, lengthUnitMm } from './ifc-util.js';
import { wallGeom } from './model-arcs.js';
import { readShape } from './wall-shape.js';
import { profileAt } from './walls/shape.js';
import { facesAt, layersAtEnds, taperOf } from './wall-taper.js';
import { headSpanAt, holeOf } from './opening-heads.js';
import { readMaterials } from './project-materials.js';
import { readBeams } from './model-beams.js';
import { CATEGORY_PRIORITY, categoryOfClass } from './section-cut-priority.js';
import { hatchSegments } from './drafting.js';
import { patSegments, patScale } from './hatch-patterns.js';

const SOLIDS = ['IFCSLAB', 'IFCROOF', 'IFCBEAM', 'IFCCOLUMN', 'IFCFOOTING', 'IFCCOVERING', 'IFCMEMBER', 'IFCPLATE'];
const SCALE = 50, CHORD = 2 * Math.PI / 180;
const FINISH = { diagonal: { color: '#d9d6cd', fill: 'diagonal' }, crosshatch: { color: '#c4c1b9', fill: 'crosshatch' } };

const memo = new WeakMap();
/** What the cut needs from the model; read again only after a change. */
export function cutInput(w) {
  const f = w.api.file?.(w.mid) || null, held = f ? memo.get(f) : null;
  if (held && held.v === f.version) return held.input;
  const api = w.api, mid = w.mid, mm = lengthUnitMm(api, mid), solids = [], seen = new Set();
  for (const cls of SOLIDS) {
    let list = [];
    try { list = ids(api, mid, cls, true); } catch (e) { continue; }
    for (const id of list) {
      if (seen.has(id)) continue;
      seen.add(id);
      const line = api.GetLine(mid, id, false);
      if (!line?.Representation) continue;
      let t;
      try { t = productTriangles(api, mid, id, mm); } catch (e) { console.error(e); continue; }
      if (!t.indices.length) continue;
      const tris = new Float64Array(t.indices.length * 3);
      for (let i = 0; i < t.indices.length; i++) { const v = t.indices[i] * 3; for (let k = 0; k < 3; k++) tris[i * 3 + k] = t.positions[v + k] * mm; }
      solids.push({ id, guid: val(line.GlobalId), cls, tris });
    }
  }
  let materials = [], beams = [];
  try { materials = readMaterials(w); } catch (e) { console.error(e); }
  try { beams = readBeams(w); } catch (e) { console.error(e); }
  const frames = new Map();
  /** World → a level's own axes (the walls' a and b are written in them): z = height above the level. */
  const frame = (levelId) => {
    if (!frames.has(levelId)) {
      let I = null;
      try { if (levelId !== undefined) I = inv4(w.storeyWorld(levelId)); } catch (e) { console.error(e); }
      frames.set(levelId, I);
    }
    return frames.get(levelId);
  };
  const input = { materials, solids, beams, frame };
  if (f) memo.set(f, { v: f.version, input });
  return input;
}

// ------------------------------------------------------------------------------------------------------------- shapes
/** The polygons' edges with the upright ones that two neighbours share taken away (by x, where an odd number of edges runs). */
function boundary(polys) {
  const segs = [], upright = new Map();
  for (const p of polys) for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length];
    if (Math.abs(a[0] - b[0]) < 0.5) {
      if (Math.abs(a[1] - b[1]) < 0.5) continue;
      const k = Math.round((a[0] + b[0]) / 2);
      if (!upright.has(k)) upright.set(k, []);
      upright.get(k).push([Math.min(a[1], b[1]), Math.max(a[1], b[1]), (a[0] + b[0]) / 2]);
    } else segs.push([a, b]);
  }
  for (const list of upright.values()) {
    const ys = list.flatMap((e) => [e[0], e[1]]).sort((a, b) => a - b), x = list[0][2];
    let from = null, to = null;
    const flush = () => { if (from !== null && to - from > 2) segs.push([[x, from], [x, to]]); from = null; };
    for (let i = 0; i + 1 < ys.length; i++) {
      const lo = ys[i], hi = ys[i + 1];
      if (hi - lo < 1e-6) continue;
      const odd = list.filter((e) => e[0] <= lo + 1e-6 && e[1] >= hi - 1e-6).length % 2 === 1;
      if (odd) { if (from !== null && lo - to > 1e-6) flush(); if (from === null) from = lo; to = hi; } else flush();
    }
    flush();
  }
  return segs;
}
/** Segments joined end to end into rings (ends within 3 mm are one point). */
export function rings(segs) {
  const CELL = 3, grid = new Map(), used = new Array(segs.length).fill(false);
  const cell = (p) => Math.floor(p[0] / CELL) + ',' + Math.floor(p[1] / CELL);
  segs.forEach((s, i) => { for (const e of [0, 1]) { const k = cell(s[e]); if (!grid.has(k)) grid.set(k, []); grid.get(k).push([i, e]); } });
  const nextFrom = (p) => {
    let best = null, bd = CELL;
    const cx = Math.floor(p[0] / CELL), cy = Math.floor(p[1] / CELL);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const [i, e] of grid.get((cx + dx) + ',' + (cy + dy)) || []) {
      if (used[i]) continue;
      const d = Math.hypot(segs[i][e][0] - p[0], segs[i][e][1] - p[1]);
      if (d < bd) { bd = d; best = [i, e]; }
    }
    return best;
  };
  const out = [];
  for (let s = 0; s < segs.length; s++) {
    if (used[s]) continue;
    used[s] = true;
    const loop = [segs[s][0], segs[s][1]];
    for (let n = nextFrom(loop[1]); n; n = nextFrom(loop[loop.length - 1])) { used[n[0]] = true; loop.push(segs[n[0]][1 - n[1]]); }
    if (loop.length > 2 && Math.hypot(loop[0][0] - loop[loop.length - 1][0], loop[0][1] - loop[loop.length - 1][1]) < 3) loop.pop();
    // points in the middle of a straight run are dropped
    const flat = (a, b, c) => Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) <= 0.5 * Math.hypot(c[0] - a[0], c[1] - a[1]);
    for (let i = 0; loop.length > 3 && i < loop.length; i++) if (flat(loop[(i + loop.length - 1) % loop.length], loop[i], loop[(i + 1) % loop.length])) { loop.splice(i, 1); i--; }
    if (loop.length > 2) out.push(loop);
  }
  return out;
}
const inRing = (p, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < (r[j][0] - r[i][0]) * (p[1] - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
/** Hatching of a set of rings read even-odd: each outer ring with the rings directly inside it left open. */
function hatched(loops, fill, pattern) {
  const depth = loops.map((r, i) => loops.filter((q, j) => j !== i && inRing(r[0], q)).length);
  return loops.flatMap((r, i) => {
    if (depth[i] % 2) return [];
    const holes = loops.filter((q, j) => depth[j] === depth[i] + 1 && inRing(q[0], r));
    if (pattern) return patSegments(r, holes, pattern, patScale(pattern, SCALE));
    return fill === 'diagonal' || fill === 'crosshatch' ? hatchSegments(r, holes, fill === 'crosshatch' ? 'cross' : 'diagonal', SCALE / 75) : [];
  });
}
/** One element's cut: its polygons (in view coordinates) and how it is filled. */
function row(key, guid, cls, parts) {
  const layers = [];
  for (const { polys, fill, color, fillColor, patternLines, materialId, kind } of parts) {
    if (!polys.length) continue;
    const edge = rings(boundary(polys));
    layers.push({ polys, fill, color, fillColor: fillColor || '#555555', ...(patternLines ? { patternLines } : {}), materialId: materialId ?? null, kind: kind || 'material', hatch: fill === 'none' ? [] : hatched(edge, fill, patternLines), outline: edge });
  }
  if (!layers.length) return null;
  return { key, guid, cls, source: 'unrolled-cut', detail: 'fine', scale: SCALE, loops: layers.flatMap((l) => l.outline), layers, boundaries: [] };
}

// -------------------------------------------------------------------------------------------------------------- walls
/** Where f is true along [0, L]: sampled every `step`, the ends found by halving. */
function stretches(f, lo, hi, step) {
  const n = Math.max(2, Math.min(20000, Math.ceil((hi - lo) / step))), out = [];
  const edge = (good, bad) => { for (let i = 0; i < 40; i++) { const m = (good + bad) / 2; if (f(m)) good = m; else bad = m; } return good; };
  let from = null, prev = lo;
  for (let i = 0; i <= n; i++) {
    const s = lo + (hi - lo) * i / n, ok = f(s);
    if (ok && from === null) from = i ? edge(s, prev) : s;
    else if (!ok && from !== null) { out.push([from, edge(prev, s)]); from = null; }
    prev = s;
  }
  if (from !== null) out.push([from, hi]);
  return out;
}
const boxOf = (pts, grow) => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } return [x0 - grow, y0 - grow, x1 + grow, y1 + grow]; };
const meets = (a, b) => a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];
const pieceBox = (pc) => boxOf(Array.from({ length: 33 }, (_, i) => pc.at(pc.L * i / 32)), 50);

/** The wall's layers with their places across it (mm, + to its left) at `ws` along it. */
function layersAt(wall, ws, L) {
  const fc = facesAt(wall, ws, L), t = fc.yl - fc.yr, sign = wall.extSide === 'right' ? -1 : 1;
  let layers = wall.assembly?.layers || [];
  if (taperOf(wall) && layers.length) { const ends = layersAtEnds(layers, wall.ts, wall.te); layers = ends ? layers.map((l, i) => ({ ...l, t: ends.a[i].t + (ends.b[i].t - ends.a[i].t) * ws / L })) : []; }
  if (!layers.length || Math.abs(layers.reduce((s, l) => s + l.t, 0) - t) > 0.01) return [{ index: -1, lo: fc.yr, hi: fc.yl, layer: null }];
  let off = sign > 0 ? fc.yl : fc.yr;
  return layers.map((layer, index) => { const end = off - sign * layer.t, r = { index, lo: Math.min(off, end), hi: Math.max(off, end), layer }; off = end; return r; });
}

function cutWalls(path, snap, input, { base, X }) {
  const levels = new Map((snap.levels || []).map((l) => [l.id, l])), materials = new Map(input.materials.map((m) => [m.id, m]));
  const rows = new Map(), walls = [], openings = [], seenOpening = new Set();
  const all = (snap.walls || []).map((wall) => {
    const g = wallGeom(wall);
    return { wall, g, box: boxOf(Array.from({ length: 17 }, (_, i) => g.at(g.L * i / 16)), (wall.t || 0) + 50) };
  });
  const holes = (wall) => [
    ...(snap.openings || []).filter((o) => o.wall === wall.id), ...(wall.holes || []).map((h) => ({ ...h, kind: 'hole' })),
  ].map(holeOf);   // MW.1647: a family void's outline has its own box
  for (const pc of path.pieces) {
    const pbox = pieceBox(pc), covered = [];   // what walls running along the path already take, per level and height
    const found = [];
    for (const { wall, g, box } of all) {
      if (!meets(box, pbox)) continue;
      const WL = g.L, at = (s) => g.param(pc.at(s));
      const inside = (slack) => (s) => { const q = at(s); if (q.s < -slack || q.s > WL + slack) return false; const f = facesAt(wall, q.s, WL); return q.off >= f.yr - 0.5 && q.off <= f.yl + 0.5; };
      const runsAlong = (s) => { const a = g.tan(Math.max(0, Math.min(WL, at(s).s))), b = pc.tan(s); return Math.abs(a[0] * b[0] + a[1] * b[1]) > 0.9; };
      const step = Math.max(5, Math.min(50, (wall.t || 100) * 0.4));
      for (let [a, b] of stretches(inside(0.01), 0, pc.L, step)) {
        const along = runsAlong((a + b) / 2);
        // a wall met across the path, not one that only stands against it (its end on the path, as where walls join)
        const bits = along ? [[a, b]] : stretches(inside(-1), a, b, step);
        for (const [c, d] of bits) if (d - c > 5) found.push({ wall, g, WL, a: c, b: d, along });
      }
    }
    found.sort((p, q) => Number(q.along) - Number(p.along) || q.b - q.a - (p.b - p.a));
    for (const hit of found) {
      const { wall, g, WL, along } = hit, level = levels.get(wall.storey)?.elevation || 0;
      const y0 = level + (wall.baseOffset || 0) - base, y1 = y0 + wall.height;
      let parts = [[hit.a, hit.b]];
      for (const c of covered) if (c.y0 < y1 - 1 && c.y1 > y0 + 1) parts = parts.flatMap(([a, b]) => [[a, Math.min(b, c.a)], [Math.max(a, c.b), b]]).filter(([a, b]) => b - a > 5);
      if (along) covered.push({ a: hit.a, b: hit.b, y0, y1 });
      for (const [a, b] of parts) cutWall({ pc, wall, g, WL, a, b, along, y0, level });
    }
  }
  function cutWall({ pc, wall, g, WL, a, b, along, y0, level }) {
    const q = (s) => g.param(pc.at(s)), ws = (s) => Math.max(0, Math.min(WL, q(s).s));
    const own = holes(wall), breaks = new Set([a, b]);
    /** The places on the path where a figure of the wall (monotone over [a, b]) passes `v`. */
    const where = (f, v) => {
      let lo = a, hi = b;
      const fa = f(a) - v, fb = f(b) - v;
      if (fa * fb >= 0) return;
      for (let i = 0; i < 45; i++) { const m = (lo + hi) / 2; if ((f(m) - v) * fa > 0) lo = m; else hi = m; }
      breaks.add((lo + hi) / 2);
    };
    const shape = readShape(wall), profile = shape.profile || {};
    const marks = [];
    for (const line of [profile.top, profile.bottom]) for (const p of line || []) marks.push(p[0]);
    for (const o of own) {
      marks.push(o.offset, o.offset + o.width);
      if (o.head) for (let i = 1; i < 32; i++) marks.push(o.offset + o.width * i / 32);
      if (o.lintel) marks.push(o.offset - o.lintel.bearing, o.offset + o.width + o.lintel.bearing);
    }
    const niches = (snap.niches || []).filter((n) => n.wall === wall.id);
    for (const n of niches) marks.push(n.offset, n.offset + n.width);
    for (const m of marks) where((s) => q(s).s, m);
    if (!along) for (const l of layersAt(wall, ws((a + b) / 2), WL)) { where((s) => q(s).off, l.lo); where((s) => q(s).off, l.hi); }
    const cut = [...breaks].sort((x, y) => x - y);
    const top = (w) => y0 + (profile.top ? profileAt(profile.top, w) : wall.height), bottom = (w) => y0 + (profile.bottom ? profileAt(profile.bottom, w) : 0);
    const groups = new Map();
    let lowest = Infinity, highest = -Infinity;
    for (let i = 0; i + 1 < cut.length; i++) {
      const sa = cut[i], sb = cut[i + 1];
      if (sb - sa < 0.01) continue;
      const mid = (sa + sb) / 2, wm = ws(mid), off = q(mid).off, wa = ws(sa), wb = ws(sb);
      // spans: [low at sa, high at sa, low at sb, high at sb]
      let spans = [[bottom(wa), top(wa), bottom(wb), top(wb)]];
      const without = (loA, hiA, loB, hiB) => {
        spans = spans.flatMap(([aA, bA, aB, bB]) => [[aA, Math.min(bA, loA), aB, Math.min(bB, loB)], [Math.max(aA, hiA), bA, Math.max(aB, hiB), bB]])
          .map(([aA, bA, aB, bB]) => [aA, Math.max(aA, bA), aB, Math.max(aB, bB)]).filter(([aA, bA, aB, bB]) => bA - aA > 0.5 || bB - aB > 0.5);
      };
      for (const o of own) {
        const sill = level - base + (o.sill || 0);
        if (wm >= o.offset && wm <= o.offset + o.width) {
          const inO = (w) => Math.max(0, Math.min(o.width, w - o.offset));
          const ha = headSpanAt(o.head, o.width, o.height, inO(wa)) || [0, 0], hb = headSpanAt(o.head, o.width, o.height, inO(wb)) || [0, 0];
          without(sill + ha[0], sill + ha[1], sill + hb[0], sill + hb[1]);
        }
        if (o.lintel && wm >= o.offset - o.lintel.bearing && wm <= o.offset + o.width + o.lintel.bearing) { const u = sill + o.height; without(u, u + o.lintel.height, u, u + o.lintel.height); }
      }
      const fc = facesAt(wall, wm, WL);
      for (const n of niches) {
        const deep = n.face === 'right' ? off <= fc.yr + n.depth : off >= fc.yl - n.depth;
        if (deep && wm >= n.offset && wm <= n.offset + n.width) { const s0 = level - base + (n.sill || 0); without(s0, s0 + n.height, s0, s0 + n.height); }
      }
      if (!spans.length) continue;
      const ls = layersAt(wall, wm, WL), l = ls.find((x) => off >= x.lo - 0.01 && off <= x.hi + 0.01 && x.hi > x.lo) || ls.reduce((best, x) => (Math.abs((x.lo + x.hi) / 2 - off) < Math.abs((best.lo + best.hi) / 2 - off) ? x : best));
      const xa = X(pc.s0 + sa), xb = X(pc.s0 + sb);
      if (!groups.has(l.index)) groups.set(l.index, { layer: l.layer, polys: [] });
      for (const [aA, bA, aB, bB] of spans) {
        const poly = [[xa, aA], [xb, aB], [xb, bB], [xa, bA]].filter((p, k, arr) => Math.hypot(p[0] - arr[(k + 1) % arr.length][0], p[1] - arr[(k + 1) % arr.length][1]) > 0.01);
        if (poly.length > 2) groups.get(l.index).polys.push(poly);
        lowest = Math.min(lowest, aA, aB); highest = Math.max(highest, bA, bB);
      }
    }
    for (const [index, grp] of groups) {
      const l = grp.layer, mat = l && l.kind !== 'cavity' ? materials.get(l.materialId) : null;
      const fill = l?.kind === 'cavity' ? 'none' : mat?.fill || 'diagonal';
      const key = wall.guid;
      if (!rows.has(key)) rows.set(key, { wall, parts: new Map() });
      const parts = rows.get(key).parts, id = index + ':' + (l?.materialId ?? '');
      if (!parts.has(id)) parts.set(id, { polys: [], fill, color: mat?.color || '#d8d5cc', fillColor: mat?.fillColor, patternLines: fill === 'none' ? null : mat?.patternLines, materialId: l?.materialId ?? null, kind: l?.kind });
      parts.get(id).polys.push(...grp.polys);
    }
    if (highest > lowest) {
      const xa = X(pc.s0 + a), xb = X(pc.s0 + b), t0 = q(a).s, t1 = q(b).s;
      walls.push({ guid: wall.guid, id: wall.id, x0: Math.min(xa, xb), x1: Math.max(xa, xb), y0: lowest, y1: highest, along: (t1 >= t0) === (xb >= xa) ? 1 : -1, xa, u: g.tan(0), rev: t1 < t0, cutAlong: along });
      // the openings the cut passes through (their gaps), for picking and the tags
      for (const o of own) {
        if (o.kind === 'hole') continue;
        const inO = (s) => { const v = q(s).s; return v >= o.offset && v <= o.offset + o.width; };
        for (const [c, d] of stretches(inO, a, b, Math.max(5, o.width / 8))) {
          const x0 = Math.min(X(pc.s0 + c), X(pc.s0 + d)), x1 = Math.max(X(pc.s0 + c), X(pc.s0 + d)), oy = level - base + (o.sill || 0);
          if (x1 - x0 < 1) continue;
          const first = !seenOpening.has(o.guid);
          seenOpening.add(o.guid);
          openings.push({ guid: o.guid, wall: wall.guid, kind: o.kind, x0, x1, y0: oy, y1: oy + o.height, mark: first ? o.mark || '' : '', width: o.width, height: o.height, sill: o.sill || 0, typeName: o.typeName || '', ...(o.ownUnits ? { ownUnits: o.ownUnits } : {}) });
        }
      }
    }
  }
  const cuts = [...rows.values()].map(({ wall, parts }) => row('wall:' + wall.guid, wall.guid, 'IfcWall', [...parts.values()])).filter(Boolean);
  return { cuts, walls, openings };
}

// ------------------------------------------------------------------------------------------------------------- solids
/** The vertical planes of a stretch of path: a straight one whole, an arc in chords. */
function chords(pc) {
  const t0 = pc.tan(0), mid = pc.tan(pc.L / 2), t1 = pc.tan(pc.L);
  const turn = (a, b) => Math.abs(Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]));
  const total = turn(t0, mid) + turn(mid, t1), n = total < 1e-6 ? 1 : Math.max(2, Math.ceil(total / CHORD));
  return Array.from({ length: n }, (_, i) => ({ s0: pc.L * i / n, s1: pc.L * (i + 1) / n, a: pc.at(pc.L * i / n), b: pc.at(pc.L * (i + 1) / n), curved: n > 1 }));
}
/** A ring clipped to the x of [0, len] (side by side). */
function clipU(ring, len) {
  let p = ring;
  for (const [keep, x] of [[(q) => q[0] >= 0, 0], [(q) => q[0] <= len, len]]) {
    const out = [];
    for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length], ia = keep(a), ib = keep(b);
      if (ia) out.push(a);
      if (ia !== ib) out.push([x, a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0])]);
    }
    p = out;
    if (p.length < 3) return null;
  }
  return p;
}
function cutSolids(path, input, { base, baseLevel, X }) {
  const I = input.frame(baseLevel), levelOk = !!I;
  const local = input.solids.map((s) => {
    const T = s.tris, p = new Float64Array(T.length);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < T.length; i += 3) {
      const x = T[i], y = T[i + 1], z = T[i + 2];
      p[i] = levelOk ? I[0] * x + I[4] * y + I[8] * z + I[12] : x;
      p[i + 1] = levelOk ? I[1] * x + I[5] * y + I[9] * z + I[13] : y;
      p[i + 2] = levelOk ? I[2] * x + I[6] * y + I[10] * z + I[14] : z - base;
      x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]);
    }
    return { ...s, p, box: [x0, y0, x1, y1] };
  });
  const polys = new Map();
  for (const pc of path.pieces) for (const c of chords(pc)) {
    const len = Math.hypot(c.b[0] - c.a[0], c.b[1] - c.a[1]);
    if (len < 0.5) continue;
    const d = [(c.b[0] - c.a[0]) / len, (c.b[1] - c.a[1]) / len], cbox = boxOf([c.a, c.b], 1);
    const station = (u) => {
      if (!c.curved) return pc.s0 + c.s0 + u;
      if (u <= 0.01) return pc.s0 + c.s0;
      if (u >= len - 0.01) return pc.s0 + c.s1;
      return pc.s0 + Math.max(c.s0, Math.min(c.s1, pc.local([c.a[0] + d[0] * u, c.a[1] + d[1] * u])));
    };
    for (const s of local) {
      if (!meets(s.box, cbox)) continue;
      const P = s.p, segs = [];
      for (let i = 0; i < P.length; i += 9) {
        const side = [0, 3, 6].map((k) => (P[i + k + 1] - c.a[1]) * d[0] - (P[i + k] - c.a[0]) * d[1] + 1e-4);
        if ((side[0] > 0) === (side[1] > 0) && (side[1] > 0) === (side[2] > 0)) continue;
        const pts = [];
        for (let k = 0; k < 3; k++) {
          const j = (k + 1) % 3;
          if ((side[k] > 0) === (side[j] > 0)) continue;
          const f = side[k] / (side[k] - side[j]), A = i + 3 * k, B = i + 3 * j;
          const x = P[A] + (P[B] - P[A]) * f, y = P[A + 1] + (P[B + 1] - P[A + 1]) * f;
          pts.push([(x - c.a[0]) * d[0] + (y - c.a[1]) * d[1], P[A + 2] + (P[B + 2] - P[A + 2]) * f]);
        }
        if (pts.length === 2 && Math.hypot(pts[0][0] - pts[1][0], pts[0][1] - pts[1][1]) > 0.01) segs.push(pts);
      }
      if (!segs.length) continue;
      for (const ring of rings(segs)) {
        const q = clipU(ring, len);
        if (!q) continue;
        const flat = q.map(([u, z]) => [X(station(u)), z]);
        let area = 0;
        for (let i = 0; i < flat.length; i++) { const a = flat[i], b = flat[(i + 1) % flat.length]; area += a[0] * b[1] - a[1] * b[0]; }
        if (Math.abs(area) < 200) continue;   // a face only touched
        if (!polys.has(s.id)) polys.set(s.id, { s, list: [] });
        polys.get(s.id).list.push(flat);
      }
    }
  }
  return [...polys.values()].map(({ s, list }) => {
    const look = FINISH[/BEAM|COLUMN|FOOTING|MEMBER/.test(s.cls) ? 'crosshatch' : 'diagonal'];
    return row('solid:' + s.guid, s.guid, 'Ifc' + s.cls.slice(3, 4) + s.cls.slice(4).toLowerCase(), [{ polys: list, ...look }]);
  }).filter(Boolean);
}

/** The whole cut of a path (unrolled-model.js pathOf). `X` turns a distance along it into the view's x. */
export function cutDrawing(path, snap, input, { base = 0, baseLevel, X = (s) => s } = {}) {
  const walls = cutWalls(path, snap, input, { base, X });
  const solids = cutSolids(path, input, { base, baseLevel, X });
  // drawn weakest first, so where two overlap the stronger is whole (the same order a section uses)
  const rank = (c) => (c.cls === 'IfcWall' ? CATEGORY_PRIORITY.wall : CATEGORY_PRIORITY[categoryOfClass(c.cls)] ?? CATEGORY_PRIORITY.other);
  const cuts = [...walls.cuts, ...solids].sort((a, b) => rank(a) - rank(b));
  let low = Infinity, high = -Infinity;
  for (const c of cuts) for (const l of c.loops) for (const p of l) { low = Math.min(low, p[1]); high = Math.max(high, p[1]); }
  return { cuts, walls: walls.walls, openings: walls.openings, low, high };
}

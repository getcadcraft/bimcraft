/* SPDX-License-Identifier: Apache-2.0 */
/**
 * outside-shell.js — Design checks, "Outside the shell" (0.16 MW.1586): beams, members, ceilings and floors that come out past the
 * outside face of the walls or through the roof. DOM-free, import-free: plain data in (outside-shell-read.js), findings out.
 * tools/bimcraft-test/outside-shell-test.mjs.
 *
 *   outsideShell(shell, tol) → { findings, counted }
 *   shell = {
 *     storeys: [{ id, name, elev (model z), loops: [[[x, y]]] (outer faces), holes: [[[x, y]]] (courtyards), walls: [{ guid, name, a, b, t }], hasWalls }],
 *     items:   [{ guid, kind ('beam' | 'member' | 'ceiling' | 'floor'), name, typeName?, storey, meant?, floorUse?,
 *                 polys: [{ outer: [[x, y]], holes?: [[[x, y]]] }] (plan; their union is the footprint), lines?: [[[x, y]]] (a beam's axis),
 *                 tops: [[x, y, z]] (points on its top) }],
 *     roof:    [[x0, y0, z0, x1, y1, z1, x2, y2, z2]]  the roof's triangles (model mm)
 *   }
 * Every length is mm in the model's own axes; areas go out in m².
 */

/** Beams and members whose name or type holds one of these are meant to stick out (matched without case; English words). */
export const MEANT_WORDS = ['balcony', 'canopy', 'overhang', 'cantilever', 'eave'];
export const MEANT_USES = new Set(['balcony', 'canopy']);
export const meantByName = (...texts) => { const s = texts.filter(Boolean).join(' ').toLowerCase(); return MEANT_WORDS.some((w) => s.includes(w)); };

export function inRing(p, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}
function toSeg(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
  const t = L > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)) : 0;
  return [a[0] + t * dx, a[1] + t * dy];
}
/** The nearest point of any ring: { d, at }. */
function nearest(p, rings) {
  let d = Infinity, at = null;
  for (const r of rings) for (let i = 0; i < r.length; i++) {
    const q = toSeg(p, r[i], r[(i + 1) % r.length]), e = Math.hypot(p[0] - q[0], p[1] - q[1]);
    if (e < d) { d = e; at = q; }
  }
  return { d, at };
}
/** The outline(s) an element is held against: inside = in an outer ring of one and in none of its courtyards. */
const regionOf = (list) => ({
  inside: (p) => list.some((s) => s.loops.some((r) => inRing(p, r)) && !s.holes.some((h) => inRing(p, h))),
  rings: list.flatMap((s) => [...s.loops, ...s.holes]),
  list,
});

// ---- intervals along one vertical line
function crossings(x, ring, out) {
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    if ((a[0] > x) !== (b[0] > x)) out.push(a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]));
  }
}
const evenOdd = (x, rings) => { const ys = []; for (const r of rings) crossings(x, r, ys); ys.sort((p, q) => p - q); const out = []; for (let i = 0; i + 1 < ys.length; i += 2) out.push([ys[i], ys[i + 1]]); return out; };
function union(list) {
  const s = list.filter((i) => i[1] > i[0]).sort((p, q) => p[0] - q[0]), out = [];
  for (const i of s) { const l = out[out.length - 1]; if (l && i[0] <= l[1]) l[1] = Math.max(l[1], i[1]); else out.push([i[0], i[1]]); }
  return out;
}
function minus(A, B) {
  const out = [];
  for (const [a0, a1] of A) {
    let at = a0;
    for (const [b0, b1] of B) {
      if (b1 <= at || b0 >= a1) continue;
      if (b0 > at) out.push([at, b0]);
      at = Math.max(at, b1);
    }
    if (at < a1) out.push([at, a1]);
  }
  return out;
}
const edgesOf = (rings) => rings.flatMap((r) => r.map((a, i) => [a, r[(i + 1) % r.length]]));
function meetX(e, f) {
  const [a, b] = e, [c, d] = f, rx = b[0] - a[0], ry = b[1] - a[1], sx = d[0] - c[0], sy = d[1] - c[1], den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-12) return null;
  const t = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / den, u = ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / den;
  return t > 0 && t < 1 && u > 0 && u < 1 ? a[0] + t * rx : null;
}

/**
 * The part of a footprint (the union of `polys`) outside a region: { area (mm²), total (mm²), reach (mm, the largest distance from the
 * outline), at (the point that far out) }. Exact for straight outlines: the plane is cut into strips at every corner and crossing.
 */
export function outsidePart(polys, region) {
  const fpEdges = edgesOf(polys.flatMap((p) => [p.outer, ...(p.holes || [])])), rgEdges = edgesOf(region.rings);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const p of polys) for (const q of p.outer) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
  const xs = [];
  const push = (x) => { if (x >= x0 && x <= x1) xs.push(x); };
  for (const [a] of fpEdges) push(a[0]);
  for (const [a] of rgEdges) push(a[0]);
  const near = rgEdges.filter(([a, b]) => Math.max(a[0], b[0]) >= x0 && Math.min(a[0], b[0]) <= x1 && Math.max(a[1], b[1]) >= y0 && Math.min(a[1], b[1]) <= y1);
  if (fpEdges.length * near.length <= 200000) for (const e of fpEdges) for (const f of near) { const x = meetX(e, f); if (x !== null) push(x); }
  for (let i = 0; i < near.length; i++) for (let j = i + 1; j < near.length; j++) { const x = meetX(near[i], near[j]); if (x !== null) push(x); }
  xs.sort((p, q) => p - q);
  let area = 0, total = 0, reach = 0, at = null;
  const look = (p) => { if (region.inside(p)) return; const n = nearest(p, region.rings); if (n.d > reach) { reach = n.d; at = p; } };
  const foot = (x) => union(polys.flatMap((p) => evenOdd(x, [p.outer, ...(p.holes || [])])));
  const inner = (x) => union(region.list.flatMap((s) => minus(union(s.loops.flatMap((r) => evenOdd(x, [r]))), union(s.holes.flatMap((h) => evenOdd(x, [h]))))));
  for (let i = 0; i + 1 < xs.length; i++) {
    const dx = xs[i + 1] - xs[i];
    if (dx < 1e-6) continue;
    const x = (xs[i] + xs[i + 1]) / 2, A = foot(x), out = minus(A, inner(x));
    total += A.reduce((s, [a, b]) => s + b - a, 0) * dx;
    area += out.reduce((s, [a, b]) => s + b - a, 0) * dx;
    for (const px of dx > 2 ? [xs[i] + 1e-4, x, xs[i + 1] - 1e-4] : [x]) for (const [a, b] of minus(foot(px), inner(px))) { look([px, a]); look([px, (a + b) / 2]); look([px, b]); }
  }
  for (const [a, b] of fpEdges) {
    const n = Math.min(400, Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 50)));
    for (let i = 0; i < n; i++) look([a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]);
  }
  return { area, total, reach, at };
}

/** How much of a polyline is outside the region (mm). */
export function outsideLength(line, region) {
  let out = 0;
  const E = edgesOf(region.rings);
  for (let i = 0; i + 1 < line.length; i++) {
    const a = line[i], b = line[i + 1], rx = b[0] - a[0], ry = b[1] - a[1], L = Math.hypot(rx, ry);
    const ts = [0, 1];
    for (const [c, d] of E) {
      const sx = d[0] - c[0], sy = d[1] - c[1], den = rx * sy - ry * sx;
      if (Math.abs(den) < 1e-12) continue;
      const t = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / den, u = ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / den;
      if (t > 0 && t < 1 && u >= 0 && u <= 1) ts.push(t);
    }
    ts.sort((p, q) => p - q);
    for (let k = 0; k + 1 < ts.length; k++) { const m = (ts[k] + ts[k + 1]) / 2; if (!region.inside([a[0] + rx * m, a[1] + ry * m])) out += (ts[k + 1] - ts[k]) * L; }
  }
  return out;
}

/** The roof's outer surface over plan point p (model z), or null where no roof covers it. */
export function roofZ(tris, p) {
  let best = null;
  for (const T of tris) {
    const ax = T[0], ay = T[1], bx = T[3] - ax, by = T[4] - ay, cx = T[6] - ax, cy = T[7] - ay, den = bx * cy - by * cx;
    if (Math.abs(den) < 1) continue;   // an upright face has no plan area
    const px = p[0] - ax, py = p[1] - ay, u = (px * cy - py * cx) / den, v = (bx * py - by * px) / den;
    if (u < -1e-9 || v < -1e-9 || u + v > 1 + 1e-9) continue;
    const z = T[2] + u * (T[5] - T[2]) + v * (T[8] - T[2]);
    if (best === null || z > best) best = z;
  }
  return best;
}

/** Which of a level's outside walls an outline point stands on: the wall whose outer face is there, else null. */
function wallAt(walls, p) {
  let best = null, d = 30;
  for (const w of walls) {
    const q = toSeg(p, w.a, w.b), e = Math.abs(Math.hypot(p[0] - q[0], p[1] - q[1]) - w.t / 2);
    if (e < d) { d = e; best = w; }
  }
  return best;
}

export function outsideShell(shell, tol = 20, words = { wall: (w) => w.name, atWall: (name) => ', at ' + name }) {
  const findings = [], storeys = new Map((shell.storeys || []).map((s) => [s.id, s]));
  const ordered = [...storeys.values()].sort((p, q) => p.elev - q.elev);
  const below = (s) => ordered.filter((o) => o.elev < s.elev - 1 && o.loops.length).pop() || null;
  const items = (shell.items || []).filter((i) => !i.meant && !MEANT_USES.has(i.floorUse) && !((i.kind === 'beam' || i.kind === 'member') && meantByName(i.name, i.typeName)));
  const none = new Map();
  const mk = (kind, level, it, vars, figures, storey) => findings.push({ id: kind + ':' + it.guid, group: 'outsideshell', kind, level, vars, figures, guids: [it.guid], storey });
  for (const it of items) {
    const s = storeys.get(it.storey);
    if (!s) continue;
    const list = s.loops.length ? [s] : [];
    if (it.kind === 'floor') { const b = below(s); if (b) list.push(b); }
    // the note: a level with walls, or with beams, members or ceilings; a lone floor on a level with no wall at all (a deck, a paving) is no building
    if (!list.length) { if (it.kind !== 'floor' || s.hasWalls) { if (!none.has(s.id)) none.set(s.id, []); none.get(s.id).push(it.guid); } }
    else if (it.polys?.length) {
      const region = regionOf(list), r = outsidePart(it.polys, region);
      if (r.reach > tol) {
        const wholly = r.total - r.area <= Math.max(1, r.total * 0.001);
        const len = it.lines?.length ? it.lines.reduce((n, l) => n + outsideLength(l, region), 0) : null;
        const w = r.at ? wallAt(list.flatMap((x) => x.walls || []), nearest(r.at, region.rings).at) : null;
        mk(wholly ? 'shellout' : 'shellpast', wholly ? 'look' : 'act', it,
          { name: it.name, wall: w ? words.atWall(words.wall(w)) : '' },
          [{ id: 'past', value: r.reach, unit: 'mm' }, len !== null ? { id: 'outlen', value: len, unit: 'mm' } : { id: 'outarea', value: r.area / 1e6, unit: 'm2' }], it.storey);
      }
    }
    // through the roof: its top above the roof's outer surface; a thing wholly above a roof below its own level is not "through" it
    let above = 0;
    for (const p of it.tops || []) {
      const z = roofZ(shell.roof || [], p);
      if (z !== null && z > s.elev + tol && p[2] - z > above) above = p[2] - z;
    }
    if (above > tol) mk('shellroof', 'act', it, { name: it.name }, [{ id: 'above', value: above, unit: 'mm' }], it.storey);
  }
  for (const [id, guids] of none) {
    const s = storeys.get(id);
    findings.push({ id: 'shellnone:' + id, group: 'outsideshell', kind: 'shellnone', level: 'look', vars: { level: s.name }, figures: [], guids: guids.slice(0, 12), storey: id });
  }
  return { findings, counted: items.length };
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * analysis-bim-plates.js — how a slab or wall drawn in BimCraft meets the frame members in the analysis (0.15 MW.634). DOM-free.
 * The usual structural-software way: every slab and wall is meshed into shell plates (mesh size from its span), and the plate
 * is tied to the frame by SHARED NODES — mesh lines run along every beam and column axis that lies in or on the plate's plane
 * (within a tolerance), along the foot of a wall on a slab and the head of a wall under one, so plate nodes fall on those axes;
 * frameOfElements (analysis-bim.js) splits the beams at those nodes, and plate-bim.js merges plate nodes with the frame's nodes
 * there. A plate edge with no member or wall under it stays free. The solver is the frame solver's own shell element (lib/frame).
 *
 *   plateSize(spanMm) → the mesh size (mm): span / 10, never under 150 mm nor over 800 mm
 *   planPlates(elements, ends, slabs, walls) → { slabs, walls, nodes: [[x, y, z]], snapped: n }
 *     slabs, walls: as readFrameElements gives them; returns copies with `size`, `points` (and z / z0 / z1 moved onto the member
 *     axis that holds them, within the tolerance), and `nodes`: the mesh nodes the frame members must be split at
 */
import { addPlates } from './frame/plate-bim.js';
import { meshOutline } from './frame/plate-mesh.js';

export const plateSize = (span) => Math.min(800, Math.max(150, span / 10));

const dist2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** Distance from p to the segment a–b (plan). */
function segDist(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}
function inPoly(pt, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > pt[1]) !== (b[1] > pt[1]) && pt[0] < (b[0] - a[0]) * (pt[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}
/** In the slab's footprint, edges included, and not inside a hole. */
const onSlab = (p, s, tol = 2) => (inPoly(p, s.outline) || s.outline.some((a, i) => segDist(p, a, s.outline[(i + 1) % s.outline.length]) <= tol))
  && !(s.holes || []).some((h) => inPoly(p, h) && !h.some((a, i) => segDist(p, a, h[(i + 1) % h.length]) <= tol));
const spanOf = (loop) => { const xs = loop.map((p) => p[0]), ys = loop.map((p) => p[1]); return [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)]; };

/** The most common value (within 1 mm) of a list, or null. */
function mode(list) {
  let best = null;
  for (const v of list) { const n = list.filter((w) => Math.abs(w - v) <= 1).length; if (!best || n > best.n) best = { v, n }; }
  return best ? best.v : null;
}

export function planPlates(elements, ends, slabsIn = [], wallsIn = []) {
  const slabs = slabsIn.map((s) => ({ ...s })), walls = wallsIn.map((w) => ({ ...w }));
  let snapped = 0;
  // member axes: [a, b, size]
  const axes = elements.map((el, k) => ({ a: ends[k][0], b: ends[k][1], el })).filter((x) => x.a && x.b);
  // 1. a slab lies on the member axes within half its thickness plus half the member's size: its mid-surface goes onto them
  for (const s of slabs) {
    const zs = [];
    for (const x of axes) {
      const tol = (s.t + (x.el.size || 0)) / 2;
      const horizontal = Math.abs(x.a[2] - x.b[2]) < 1;
      const ends1 = horizontal ? [x.a, x.b] : [x.a[2] >= x.b[2] ? x.a : x.b];   // a column counts by its head
      for (const p of ends1) if (Math.abs(p[2] - s.z) <= tol && onSlab([p[0], p[1]], s)) zs.push(p[2]);
    }
    const z = mode(zs);
    if (z !== null && Math.abs(z - s.z) > 1e-6) { s.z = z; snapped++; }
  }
  // 2. a wall stands on a slab / under one: its foot and head go onto the slab's surface
  for (const w of walls) {
    const mid = [(w.from[0] + w.to[0]) / 2, (w.from[1] + w.to[1]) / 2];
    for (const s of slabs) {
      if (!onSlab(mid, s, 2) && !onSlab(w.from, s) && !onSlab(w.to, s)) continue;
      if (Math.abs(w.z0 - s.z) <= s.t) { if (w.z0 !== s.z) snapped++; w.z0 = s.z; w.footSlab = s; }
      else if (Math.abs(w.z1 - s.z) <= s.t) { if (w.z1 !== s.z) snapped++; w.z1 = s.z; w.headSlab = s; }
    }
  }
  // 3. slab mesh lines: member ends in the plane (within the footprint) and the ends of walls standing on the slab
  const snapTo = (v, list) => { for (const q of list) if (Math.abs(q - v) <= 10 && q !== v) return q; return v; };
  for (const s of slabs) {
    const pts = [];
    for (const x of axes) {
      const tol = (s.t + (x.el.size || 0)) / 2;
      const horizontal = Math.abs(x.a[2] - x.b[2]) < 1;
      for (const p of horizontal ? [x.a, x.b] : [x.a[2] >= x.b[2] ? x.a : x.b]) if (Math.abs(p[2] - s.z) <= tol && onSlab([p[0], p[1]], s)) pts.push([p[0], p[1]]);
    }
    for (const w of walls) if (w.footSlab === s || w.headSlab === s) pts.push(w.from, w.to);
    // points a few mm off an outline corner's line are that line (no slivers)
    const ox = s.outline.map((p) => p[0]), oy = s.outline.map((p) => p[1]);
    s.points = pts.map((p) => [snapTo(p[0], ox), snapTo(p[1], oy)]);
    const [sx, sy] = spanOf(s.outline);
    s.size = plateSize(Math.min(sx, sy));
  }
  // 4. mesh the slabs (a scratch frame), then the walls with the slab nodes along their line as points
  const scratch = { nodes: [], plates: [], materials: [] };
  const nodes = () => scratch.nodes.map((n) => [n.x, n.y, n.z]);
  addPlates(scratch, { slabs }, { fc: 28 });
  const slabNodes = nodes();
  for (const w of walls) {
    const L = dist2(w.from, w.to), H = w.z1 - w.z0;
    if (!(L > 0 && H > 0)) continue;
    const ex = [(w.to[0] - w.from[0]) / L, (w.to[1] - w.from[1]) / L];
    const pts = [];
    for (const [slab, v, z] of [[w.footSlab, 0, w.z0], [w.headSlab, H, w.z1]]) {
      if (!slab) continue;
      for (const n of slabNodes) {
        if (Math.abs(n[2] - z) > 1) continue;
        const du = (n[0] - w.from[0]) * ex[0] + (n[1] - w.from[1]) * ex[1];
        if (du < -1 || du > L + 1) continue;
        const off = Math.hypot(n[0] - (w.from[0] + ex[0] * du), n[1] - (w.from[1] + ex[1] * du));
        if (off <= 1) pts.push([du, v]);
      }
    }
    w.points = pts;
    // along a slab the wall's nodes are the slab's: never finer than the slab's own mesh, so every foot node is a slab node
    w.size = Math.max(plateSize(Math.min(L, H)), w.footSlab?.size || 0, w.headSlab?.size || 0);
  }
  const wallScratch = { nodes: [], plates: [], materials: [] };
  addPlates(wallScratch, { walls }, { fc: 28 });
  const all = [...slabNodes, ...wallScratch.nodes.map((n) => [n.x, n.y, n.z])];
  return { slabs, walls, nodes: all, snapped };
}

export { meshOutline };

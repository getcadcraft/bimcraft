/* SPDX-License-Identifier: Apache-2.0 */
/**
 * snap-feats.js — the points the elements of a level offer to every plan tool (0.12.2 FX.718): column centres and corners, door and window
 * edges and centres, drafting-line ends and middles, beam ends and middles, floor corners and edge middles. DOM-free: bin/test-bimcraft.mjs --snap runs it.
 *
 *   featPoints({ walls, openings, columns, beams, floors, lines }, storey) → [{ p: [x, y], kind: 'end' | 'mid' | 'centre' | 'edge', what }]
 *     walls [{ guid, storey, a, b, t, bulge }], openings [{ wallGuid, offset, width }] (door / window: edges on both wall faces, centre on the centre line),
 *     columns [{ storey, at, width, depth, angle, shape }], beams [{ storey, a, b }], floors [{ storey, points }], lines [{ storey, pts, closed }]
 *   settings (snap-core.js) decide which of these are used; this only lists them. Plan mm.
 */
import { wallGeom } from './model-arcs.js';

const DEG = Math.PI / 180;
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const ok = (p) => Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]);

/** [centre, four corners] of a column (a round one: the four quadrant points). */
export function columnPts(c) {
  const a = (c.angle || 0) * DEG, ca = Math.cos(a), sa = Math.sin(a), hw = (c.width || 0) / 2, hd = (c.depth || c.width || 0) / 2;
  const at = (x, y) => [c.at[0] + x * ca - y * sa, c.at[1] + x * sa + y * ca];
  if (c.shape === 'round') return [c.at, at(hw, 0), at(0, hw), at(-hw, 0), at(0, -hw)];
  return [c.at, at(-hw, -hd), at(hw, -hd), at(hw, hd), at(-hw, hd)];
}

export function featPoints(data, storey) {
  const out = [], add = (p, kind, what) => { if (ok(p)) out.push({ p: [p[0], p[1]], kind, what }); };
  for (const c of data.columns || []) {
    if (c.storey !== storey || !ok(c.at)) continue;
    const pts = columnPts(c);
    add(pts[0], 'centre', 'column');
    for (const q of pts.slice(1)) add(q, 'end', 'column');
  }
  const walls = new Map((data.walls || []).map((w) => [w.guid, w]));
  for (const o of data.openings || []) {
    const w = walls.get(o.wallGuid);
    if (!w || w.storey !== storey || !(o.width > 0)) continue;
    let g = null;
    try { g = wallGeom(w); } catch { g = null; }
    if (!g) continue;
    const half = (w.t || 0) / 2;
    for (const s of [o.offset, o.offset + o.width]) for (const off of half > 0 ? [-half, half] : [0]) add(g.at(s, off), 'edge', 'opening');
    add(g.at(o.offset + o.width / 2, 0), 'centre', 'opening');
  }
  for (const b of data.beams || []) {
    if (b.storey !== storey) continue;
    add(b.a, 'end', 'beam'); add(b.b, 'end', 'beam'); if (ok(b.a) && ok(b.b)) add(mid(b.a, b.b), 'mid', 'beam');
  }
  const ring = (pts, closed, what) => {
    const n = pts.length;
    pts.forEach((p, i) => { add(p, 'end', what); if (i + 1 < n || closed) add(mid(p, pts[(i + 1) % n]), 'mid', what); });
  };
  for (const f of data.floors || []) if (f.storey === storey && f.points?.length >= 3) ring(f.points, true, 'floor');
  for (const d of data.lines || []) {
    if (d.storey !== storey || !(d.pts?.length >= 2)) continue;
    if (d.center && d.radius > 0) {   // MW.562: an arc or a circle snaps at its ends, its middle and its centre
      const at = (a) => [d.center[0] + d.radius * Math.cos(a * Math.PI / 180), d.center[1] + d.radius * Math.sin(a * Math.PI / 180)];
      add(d.center, 'centre', 'arc');
      if (d.kind === 'circle') for (const a of [0, 90, 180, 270]) add(at(a), 'end', 'arc');
      else { add(at(d.a0), 'end', 'arc'); add(at(d.a1), 'end', 'arc'); add(at((d.a0 + d.a1) / 2), 'mid', 'arc'); }
      continue;
    }
    if (d.kind === 'spline') {   // MW.660: a spline snaps at its ends and at the points it passes through, not at every chord
      const on = d.mode === 'through' ? d.ctl : d.closed ? [] : [d.pts[0], d.pts[d.pts.length - 1]];
      for (const p of on) add(p, 'end', 'line');
      continue;
    }
    ring(d.pts, !!d.closed, 'line');
  }
  return out;
}

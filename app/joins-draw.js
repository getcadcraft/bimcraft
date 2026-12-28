/* SPDX-License-Identifier: Apache-2.0 */
/**
 * joins-draw.js — joined elements on drawings (MW.1531). No DOM. The bodies are already cut in the model (joins-model.js), so
 * slices of them come out right; this handles what is drawn from parameters (walls) and the line between two elements of one
 * material. 2D clipping is walls/layerjoin.js subtractConvex on convex parts, so a winner of any shape cuts.
 *
 *   joinDrawPairs(w) → [{ winner, loser (GlobalIds), winnerId, loserId, same (one material) }]
 *   joinPlanScene(scene, pairs, keyBase)                        a plan scene (mui-data.js makeScene), in place
 *   joinSectionCuts(cuts, joins)                                section cut faces; joins: [{ win, lose (keys), same }]
 */
import { subtractConvex } from './walls/layerjoin.js';
import { planeTriangulate } from './ifc/geo-tri.js';
import { wallPlanEdges } from './wall-plan-graphics.js';
import { chainLoops } from './model-plan.js';
import { readJoins, joinElements, loserOf, materialKey } from './joins-model.js';

export function joinDrawPairs(w) {
  const list = readJoins(w);
  if (!list.length) return [];
  const E = joinElements(w), mats = new Map();
  const mat = (e) => { if (!mats.has(e.id)) mats.set(e.id, materialKey(w, e.id)); return mats.get(e.id); };
  return list.filter((j) => E.has(j.a) && E.has(j.b)).map((j) => {
    const x = E.get(j.wins), y = E.get(loserOf(j));
    return { winner: x.guid, loser: y.guid, winnerId: x.id, loserId: y.id, same: mat(x) !== '' && mat(x) === mat(y) };
  });
}

// ---------------------------------------------------------------------------------------------------------------- polygons
const turn = (a, b, c) => (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
function convexParts(ring) {
  let s = 0, convex = true;
  for (let i = 0; i < ring.length && convex; i++) {
    const z = turn(ring[i], ring[(i + 1) % ring.length], ring[(i + 2) % ring.length]);
    if (Math.abs(z) < 1e-6) continue;
    if (!s) s = Math.sign(z); else if (Math.sign(z) !== s) convex = false;
  }
  if (convex) return [ring];
  const ix = planeTriangulate([ring.map((p) => [p[0], p[1], 0])]), out = [];
  for (let i = 0; i + 2 < ix.length; i += 3) out.push([ring[ix[i]], ring[ix[i + 1]], ring[ix[i + 2]]]);
  return out;
}
/** The outline of polygons that may overlap or share edges, as rings. */
export function unionRings(polys) {
  if (polys.length < 2) return polys;
  const rings = [], segs = [];
  for (const p of wallPlanEdges([{ pieces: polys }])) {
    if (p.length > 2) rings.push(p); else segs.push(p[0][0], p[0][1], p[1][0], p[1][1]);
  }
  for (const l of chainLoops(segs)) rings.push(pairs(l));
  return rings;
}
/** polys less the cutting rings. */
export function minusRings(polys, cutters) {
  let out = polys, split = false;
  for (const ring of cutters) {
    const parts = convexParts(ring);
    if (parts.length > 1) split = true;
    for (const c of parts) out = out.flatMap((p) => (p.length >= 3 ? subtractConvex(p, c) : []));
  }
  return split ? unionRings(out) : out;
}
/** A flat [x, y, …] loop as points, the closing repeat left out. */
function pairs(flat) {
  const out = [];
  for (let i = 0; i + 1 < flat.length; i += 2) out.push([flat[i], flat[i + 1]]);
  if (out.length > 1 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) < 0.02) out.pop();
  return out;
}
const inside = (p, ring) => {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
};
const onEdge = (p, ring, tol = 0.5) => ring.some((a, i) => {
  const b = ring[(i + 1) % ring.length], dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
  const t = L ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy) <= tol;
});
/** The parts of segment a-b that `drop(midpoint)` does not take, split where it meets the rings' edges and corners. */
function keptParts(a, b, rings, drop) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy, cuts = [0, 1];
  if (!L2) return [];
  for (const ring of rings) ring.forEach((c, i) => {
    const e = ring[(i + 1) % ring.length], ex = e[0] - c[0], ey = e[1] - c[1], den = dx * ey - dy * ex;
    if (Math.abs(den) > 1e-9 * L2) { const t = ((c[0] - a[0]) * ey - (c[1] - a[1]) * ex) / den, u = ((c[0] - a[0]) * dy - (c[1] - a[1]) * dx) / den; if (t > 0 && t < 1 && u >= -1e-6 && u <= 1 + 1e-6) cuts.push(t); }
    const tc = ((c[0] - a[0]) * dx + (c[1] - a[1]) * dy) / L2;
    if (tc > 0 && tc < 1 && Math.hypot(c[0] - a[0] - tc * dx, c[1] - a[1] - tc * dy) < 0.5) cuts.push(tc);
  });
  cuts.sort((p, q) => p - q);
  const out = [], at = (t) => [a[0] + t * dx, a[1] + t * dy];
  for (let i = 0; i + 1 < cuts.length; i++) {
    if ((cuts[i + 1] - cuts[i]) * Math.sqrt(L2) < 0.05) continue;
    if (!drop(at((cuts[i] + cuts[i + 1]) / 2))) out.push([at(cuts[i]), at(cuts[i + 1])]);
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------- plan
/** A wall's plan row with the rings taken out of its outline, its layers and its lines. */
function cutRow(row, rings) {
  const within = (p) => rings.some((r) => inside(p, r) && !onEdge(p, r));
  const out = { ...row, pieces: minusRings(row.pieces || [row.poly], rings) };
  if (row.layers) out.layers = row.layers.map((l) => {
    const hatch = [];
    for (let i = 0; i + 3 < (l.hatch?.length || 0); i += 4) for (const [p, q] of keptParts([l.hatch[i], l.hatch[i + 1]], [l.hatch[i + 2], l.hatch[i + 3]], rings, within)) hatch.push(p[0], p[1], q[0], q[1]);
    return { ...l, polys: minusRings(l.polys, rings), hatch };
  });
  if (row.boundaries) out.boundaries = row.boundaries.map((b) => ({ ...b, paths: b.paths.flatMap((path) => path.slice(1).flatMap((q, i) => keptParts(path[i], q, rings, within))) })).filter((b) => b.paths.length);
  return out;
}

export function joinPlanScene(scene, list, keyBase = 0) {
  if (!list.length) return scene;
  const cutAt = new Map((scene.cut || []).map((c, i) => [c.key, i]));
  let changed = false;
  for (const p of list) {
    const wallAt = (guid) => scene.walls.findIndex((x) => x.guid === guid);
    const wl = wallAt(p.loser), ww = wallAt(p.winner);
    const cl = cutAt.get(keyBase + p.loserId), cw = cutAt.get(keyBase + p.winnerId);
    const ringsOf = (i) => (scene.cut[i].loops || []).map(pairs).filter((r) => r.length >= 3);
    if (wl >= 0 && cw !== undefined) {
      const rings = ringsOf(cw);
      if (!rings.length) continue;
      scene.walls[wl] = cutRow(scene.walls[wl], rings); changed = true;
    }
    if (!p.same) continue;
    const wall = wl >= 0 ? wl : ww, mesh = wl >= 0 ? cw : ww >= 0 ? cl : undefined;
    if (wall >= 0 && mesh !== undefined) {   // one outline round both, no line between them
      const rings = ringsOf(mesh);
      if (!rings.length) continue;
      scene.walls[wall] = { ...scene.walls[wall], joinFill: [...(scene.walls[wall].joinFill || []), ...rings] };   // filled and outlined with the wall
      scene.cut[mesh] = { ...scene.cut[mesh], segs: [] }; changed = true;
    } else if (cl !== undefined && cw !== undefined) {
      const a = ringsOf(cl), b = ringsOf(cw);
      for (const [i, other] of [[cl, b], [cw, a]]) {
        const s = scene.cut[i].segs, kept = [];
        for (let k = 0; k + 3 < s.length; k += 4) for (const [u, v] of keptParts([s[k], s[k + 1]], [s[k + 2], s[k + 3]], other, (m) => other.some((r) => onEdge(m, r)))) kept.push(u[0], u[1], v[0], v[1]);
        scene.cut[i] = { ...scene.cut[i], segs: kept };
      }
    }
  }
  if (changed) {
    const rows = scene.walls.filter((x) => !x.faded && !x.ht && x.seeAlpha == null);
    scene.wallEdges = rows.some((x) => x.pieces?.length || x.joinFill?.length) ? wallPlanEdges(rows) : null;
  }
  return scene;
}

// ---------------------------------------------------------------------------------------------------------------- sections
const boxOf = (p) => p.reduce((b, q) => [Math.min(b[0], q[0]), Math.min(b[1], q[1]), Math.max(b[2], q[0]), Math.max(b[3], q[1])], [Infinity, Infinity, -Infinity, -Infinity]);
/** The winner is drawn whole and the loser stops at it, whatever their priorities; of one material: one outline, no line between. */
export function joinSectionCuts(cuts, joins, original = cuts) {
  if (!joins?.length) return cuts;
  const out = cuts.slice(), at = new Map();
  out.forEach((c, i) => { if (!at.has(c.key)) at.set(c.key, []); at.get(c.key).push(i); });
  for (const j of joins) {
    const winners = at.get(j.win) || [], losers = at.get(j.lose) || [];
    if (!winners.length || !losers.length) continue;
    const rings = winners.flatMap((i) => original[i].loops || []).filter((l) => l.length >= 3);
    if (!rings.length) continue;
    const near = rings.map(boxOf), within = (p) => rings.some((r) => inside(p, r) && !onEdge(p, r));
    for (const i of losers) {
      const c = out[i], mine = (c.loops || []).map(boxOf);
      if (!mine.some((a) => near.some((b) => a[0] <= b[2] + 0.5 && b[0] <= a[2] + 0.5 && a[1] <= b[3] + 0.5 && b[1] <= a[3] + 0.5))) continue;
      const row = { ...c, loops: minusRings(c.loops, rings) };
      if (c.layers) {
        row.layers = c.layers.map((l) => ({ ...l, polys: minusRings(l.polys, rings), hatch: l.hatch?.length ? hatchOutside(l.hatch, rings, within) : l.hatch }));
        row.boundaries = (c.boundaries || []).map((b) => ({ ...b, paths: (b.paths || []).flatMap((path) => path.slice(1).flatMap((q, k) => keptParts(path[k], q, rings, within))) })).filter((b) => b.paths.length);
      }
      if (j.same) {
        const w = winners[0];
        out[w] = { ...out[w], loops: unionRings([...(out[w].loops || []), ...row.loops]) };
        row.loops = [];
      }
      out[i] = row;
    }
  }
  return out;
}
/** Hatch lines ([x0, y0, x1, y1, …] or [[p, q]…]) with what lies in the rings left out. */
function hatchOutside(h, rings, within) {
  if (typeof h[0] === 'number') {
    const out = [];
    for (let i = 0; i + 3 < h.length; i += 4) for (const [p, q] of keptParts([h[i], h[i + 1]], [h[i + 2], h[i + 3]], rings, within)) out.push(p[0], p[1], q[0], q[1]);
    return out;
  }
  return h.flatMap(([p, q]) => keptParts(p, q, rings, within));
}

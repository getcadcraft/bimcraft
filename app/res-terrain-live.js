/* SPDX-License-Identifier: Apache-2.0 */
/**
 * res-terrain-live.js (MW.626): a ground brush stroke that is worked ON THE WAY, dab by dab, while the button is held. Pure: no DOM, no model, no three.js.
 * One working copy of the ground (points and triangles, in the ground's own mm); each dab densifies under the brush in place and changes heights in place,
 * so what a dragged stroke shows is what the release stores (the same maths as one click, res-terrain-brush.js), and only the points under the brush
 * (and, where the mesh had to be split, the new triangles) are touched. The surface is never copied again after the stroke starts.
 *
 *   createLive(points, faces, o)   o = { mode, r, amount, falloff, target, spacing, limit, fixed }   → live
 *   live.dab(at)        → { touched: [point index], grew: bool }   `at` = [{ x, y }] new dab centers; heights change at once
 *   live.P · live.F     the working points ({ x, y, z }) and triangles (F is replaced when the mesh grows: read it again after a dab that `grew`)
 *   live.n0             how many points the ground had before the stroke
 *   live.changed        Set of point indexes the stroke moved
 *   live.cutFill()      → { cut, fill } in the ground's unit³ for the stroke so far
 *   live.spec()         → { edits, added, faces? } for shapeTerrain (res-terrain.js): the whole stroke as ONE change
 *   live.capped         the point limit was reached while densifying
 */
import { brushStroke, densify, strokeCutFill } from './res-terrain-brush.js';

export function createLive(points, faces, o = {}) {
  const P = points.map((q) => ({ x: q.x, y: q.y, z: q.z })), n0 = P.length;
  const B = P.map((q) => ({ x: q.x, y: q.y, z: q.z }));   // the heights the stroke started from (new points: the height they were made with)
  let F = faces, grew = false;
  const changed = new Set();
  const live = {
    P, n0, changed, capped: false,
    get F() { return F; },
    get grew() { return grew; },
    dab(at) {
      const centres = (at || []).filter((q) => Number.isFinite(q?.x) && Number.isFinite(q?.y));
      if (!centres.length) return { touched: [], grew: false };
      const had = P.length;
      const dn = densify(P, F, centres, o.r, o.spacing, o.limit ?? Infinity, { inPlace: true });
      if (dn.added) { F = dn.faces; grew = true; for (let i = had; i < P.length; i++) B.push({ x: P[i].x, y: P[i].y, z: P[i].z }); }
      if (dn.capped) live.capped = true;
      const edits = brushStroke(P, F, { mode: o.mode, at: centres, r: o.r, amount: o.amount, falloff: o.falloff, target: o.target, fixed: o.fixed });
      const touched = [];
      for (const e of edits) { P[e.i].z = e.z; changed.add(e.i); touched.push(e.i); }
      return { touched, grew: !!dn.added };
    },
    cutFill() {
      if (!changed.size) return { cut: 0, fill: 0 };
      return strokeCutFill(B, P.map((q) => q.z), F, { changed });
    },
    spec() {
      const edits = [];
      for (const i of changed) if (P[i].z !== B[i].z) edits.push({ i, z: P[i].z });
      return { edits, added: B.slice(n0).map((q) => ({ x: q.x, y: q.y, z: q.z })), faces: grew ? F : undefined };
    },
  };
  return live;
}

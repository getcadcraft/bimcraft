/* SPDX-License-Identifier: Apache-2.0 */
/**
 * place-preview.js — what Paste and Place carry under the pointer (0.14 MW.211): the thing itself as triangles and
 * line segments in its own coordinates, groups and component placements inside it multiplied through. No DOM, no
 * three.js: view3d.js draws it (never part of the model, so never picked, snapped to, saved or rendered).
 *
 *   previewOf(top, lookup, {off}) → {mode, triCount, segCount, tris, segs}
 *     top      a definition; lookup(defId) → the definition a placement points at
 *     off      names of hidden tags (their placements are left out, as the view would leave them out)
 *     mode     'full'  faces and edges
 *              'edges' more than PREVIEW_TRI_BUDGET triangles: edges only
 *              'box'   more than PREVIEW_SEG_BUDGET edges, or nothing to show: the caller draws a box
 *     tris     Float32Array, 9 numbers per triangle · segs  Float32Array, 6 numbers per segment
 * Matrices are multiplied and points moved in 64-bit; only the finished display arrays are 32-bit (as all of the view).
 */
import { IDENT, apply, mmul } from './vec.js';
import { faceTris } from './model.js';
import { FL_HIDE, FL_SHARP } from './mesh.js';

/** Above this many triangles the preview shows edges only. */
export const PREVIEW_TRI_BUDGET = 20000;
/** Above this many edge segments the preview is the outline box. */
export const PREVIEW_SEG_BUDGET = 60000;
const DEPTH = 32;

const meshOf = (d) => (d.mesh ? d.shown || d.mesh : null);
/** A mesh edge shows as a line where it is open or sharp (as when the view draws the model). */
const meshLine = (S, h) => !S.heDead(h) && !(S.hTw[h] >= 0 && S.hTw[h] < h) && (S.hTw[h] < 0 || (S.hFl[h] & FL_SHARP) !== 0);

/** Triangles and segments of one definition's own geometry. */
function ownCount(d) {
  let tri = 0, seg = 0;
  const S = meshOf(d);
  if (S) {
    for (let f = 0; f < S.nf; f++) if (!S.faceDead(f) && !(S.fFl[f] & FL_HIDE)) tri += S.faceSize(f) - 2;
    for (let h = 0; h < S.nh; h++) if (meshLine(S, h)) seg++;
    return { tri, seg };
  }
  for (const f of d.faces.values()) if (!f.hidden) tri += Math.max(0, f.loops.reduce((n, l) => n + l.length, 0) + 2 * (f.loops.length - 1) - 2);
  for (const e of d.edges.values()) if (!e.soft && !e.hidden) seg++;
  return { tri, seg };
}

export function previewOf(top, lookup, { off = new Set() } = {}) {
  const shown = (i) => !i.hidden && !(i.tag && off.has(i.tag));
  // count first, once per definition, so a thing placed thousands of times is not walked just to find it is too big
  const counts = new Map();
  const count = (d, depth) => {
    let c = counts.get(d);
    if (c) return c;
    c = ownCount(d);
    counts.set(d, c);
    if (depth < DEPTH) for (const i of d.insts.values()) {
      const k = shown(i) && lookup(i.def);
      if (!k) continue;
      const s = count(k, depth + 1);
      c.tri += s.tri; c.seg += s.seg;
    }
    return c;
  };
  const total = count(top, 0);
  const mode = total.seg > PREVIEW_SEG_BUDGET || (!total.seg && (!total.tri || total.tri > PREVIEW_TRI_BUDGET)) ? 'box' : total.tri > PREVIEW_TRI_BUDGET ? 'edges' : 'full';
  const out = { mode, triCount: total.tri, segCount: total.seg, tris: new Float32Array(0), segs: new Float32Array(0) };
  if (mode === 'box') return out;
  const tris = [], segs = [];
  const point = (to, m, p) => { const q = apply(m, p); to.push(q[0], q[1], q[2]); };
  const walk = (d, m, depth) => {
    const c = counts.get(d);
    if (!c || !(c.seg || (c.tri && mode === 'full'))) return;   // nothing to draw anywhere below
    const S = meshOf(d);
    if (S) {
      const vert = (v) => [S.P[v * 3], S.P[v * 3 + 1], S.P[v * 3 + 2]];
      if (mode === 'full') {
        const T = S.triangulate();
        for (let i = 0; i < T.n; i++) for (let k = 0; k < 3; k++) point(tris, m, vert(S.hV[T.tri[i * 3 + k]]));
      }
      for (let h = 0; h < S.nh; h++) if (meshLine(S, h)) { point(segs, m, vert(S.hV[h])); point(segs, m, vert(S.head(h))); }
      return;
    }
    if (mode === 'full') for (const f of d.faces.values()) if (!f.hidden) for (const tri of faceTris(d, f)) for (const v of tri) point(tris, m, d.verts.get(v));
    for (const e of d.edges.values()) if (!e.soft && !e.hidden) { point(segs, m, d.verts.get(e.a)); point(segs, m, d.verts.get(e.b)); }
    if (depth < DEPTH) for (const i of d.insts.values()) {
      const k = shown(i) && lookup(i.def);
      if (k) walk(k, mmul(m, i.m), depth + 1);
    }
  };
  walk(top, IDENT, 0);
  out.tris = new Float32Array(tris);
  out.segs = new Float32Array(segs);
  return out;
}

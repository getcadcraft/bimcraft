/* SPDX-License-Identifier: Apache-2.0 */
/**
 * view3d-lines.js — a saved 3D view as a line drawing (0.16 MW.1631), DOM-free. Triangles with world matrices and a camera
 * go in, 2D line pieces come out, in millimeters on the page with the middle of the frame at 0,0 (y up).
 *
 *   view3dLines({ parts, camera, w, h, planes, groups, near }) → { lines: [[x0, y0, x1, y1, pen]], fills: [[loop, …]], tris }
 *     parts   [{ pos: Float32Array (x,y,z…), index: triangle corners, ids: element of each triangle, nSolid: triangles from
 *             here on are pale, matrix: 16 numbers column-major | null }]
 *     camera  { eye: [x,y,z], dir: [x,y,z], fov (vertical, degrees) }   world axes with +Y up (the 3D view's)
 *     w, h    the frame on the page, mm; the camera's fov fills h, as the picture of the same view does
 *     planes  [{ n: [x,y,z], c }] kept where n·p + c ≥ 0; groups = which planes make one cell: what is kept is in ANY cell
 *     pen     PEN.crease, PEN.outline (outlines, open borders and cut outlines), PEN.pale (other phases: hides nothing)
 *
 * Method: edges are found in world space per element (creases, open borders, outlines as seen from the eye), clipped to the
 * cells, to a near plane and to the frame, and projected with a perspective divide. -1/depth is linear on the page for a
 * flat face, so each face is an outline with a depth plane, and a point of a line is hidden when a face covering it is nearer.
 */
export const PEN = { crease: 0, outline: 1, pale: 2 };
export const CREASE_DEG = 25;
const ROUND_DEG = 31;   // a round shape is read as 12 flat faces (30° apart): a run of such bends is a curve, not a crease
const WELD = 1e-4;      // m: corners closer than this are one

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** The camera's frame, as a three.js camera looking along `dir` with +Y up has it. */
export function cameraBasis(dir) {
  const back = unit([-dir[0], -dir[1], -dir[2]]);
  let right = cross([0, 1, 0], back);
  if (Math.hypot(...right) < 1e-9) { back[2] += 1e-4; const z = unit(back); back.splice(0, 3, ...z); right = cross([0, 1, 0], back); }
  right = unit(right);
  return { right, up: cross(back, right), fwd: [-back[0], -back[1], -back[2]] };
}

/** The elements' triangles in world space, corners welded. */
function gather(parts) {
  const elements = new Map();
  let tris = 0;
  for (const part of parts) {
    const { pos, index, ids, matrix: m } = part, nSolid = part.nSolid ?? index.length / 3;
    const at = (i) => {
      const x = pos[3 * i], y = pos[3 * i + 1], z = pos[3 * i + 2];
      return m ? [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]] : [x, y, z];
    };
    for (let t = 0; t * 3 + 2 < index.length; t++) {
      const pale = t >= nSolid, key = (ids ? ids[t] : 0) + (pale ? 'p' : '');
      let e = elements.get(key);
      if (!e) elements.set(key, e = { pale, verts: [], seen: new Map(), tris: [] });
      const c = [0, 1, 2].map((k) => {
        const p = at(index[3 * t + k]), id = Math.round(p[0] / WELD) + ',' + Math.round(p[1] / WELD) + ',' + Math.round(p[2] / WELD);
        let v = e.seen.get(id);
        if (v === undefined) { v = e.verts.length; e.verts.push(p); e.seen.set(id, v); }
        return v;
      });
      if (c[0] === c[1] || c[1] === c[2] || c[0] === c[2]) continue;
      const u = sub(e.verts[c[1]], e.verts[c[0]]), v = sub(e.verts[c[2]], e.verts[c[0]]), n = cross(u, v), area = Math.hypot(...n);
      if (!(area > 1e-10)) continue;
      e.tris.push({ c, n: [n[0] / area, n[1] / area, n[2] / area] });
      tris++;
    }
  }
  return { elements: [...elements.values()], tris };
}

/** Edges of one element → the ones a drawing shows: [{ a, b, pen }] (corner points). */
export function featureEdges(e, eye) {
  const V = e.verts, edges = new Map();
  const add = (i, j, tri, opp) => {
    const id = i < j ? i * 1e7 + j : j * 1e7 + i;
    let x = edges.get(id);
    if (!x) edges.set(id, x = { i, j, faces: [] });
    x.faces.push({ tri, opp });
  };
  for (const t of e.tris) for (let k = 0; k < 3; k++) add(t.c[k], t.c[(k + 1) % 3], t, t.c[(k + 2) % 3]);
  // a corner of one face lying on another's open edge (a cut opening leaves such joints) splits that edge, so both sides meet
  const open = [...edges.values()].filter((x) => x.faces.length === 1);
  if (open.length && open.length <= 4000) {
    const corners = [...new Set(open.flatMap((x) => [x.i, x.j]))].sort((a, b) => V[a][0] - V[b][0]), xs = corners.map((i) => V[i][0]);
    const first = (x) => { let lo = 0, hi = xs.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (xs[mid] < x) lo = mid + 1; else hi = mid; } return lo; };
    for (const x of open) {
      const A = V[x.i], B = V[x.j], d = sub(B, A), L2 = dot(d, d), on = [];
      for (let k = first(Math.min(A[0], B[0]) - 2e-4); k < xs.length && xs[k] <= Math.max(A[0], B[0]) + 2e-4; k++) {
        const v = corners[k];
        if (v === x.i || v === x.j) continue;
        const p = sub(V[v], A), s = dot(p, d) / L2;
        if (s > 1e-6 && s < 1 - 1e-6 && Math.hypot(p[0] - d[0] * s, p[1] - d[1] * s, p[2] - d[2] * s) < 2e-4) on.push([s, v]);
      }
      if (!on.length) continue;
      on.sort((a, b) => a[0] - b[0]);
      const run = [x.i, ...on.map((o) => o[1]), x.j], face = x.faces[0];
      edges.delete(x.i < x.j ? x.i * 1e7 + x.j : x.j * 1e7 + x.i);
      for (let k = 0; k + 1 < run.length; k++) add(run[k], run[k + 1], face.tri, face.opp);
    }
  }
  // flat faces (coplanar triangles joined), so a round shape can be told from a crease
  for (const t of e.tris) t.up = t;
  const root = (t) => { while (t.up !== t) { t.up = t.up.up; t = t.up; } return t; };
  for (const x of edges.values()) if (x.faces.length === 2 && Math.abs(dot(x.faces[0].tri.n, x.faces[1].tri.n)) > 0.99995) { const a = root(x.faces[0].tri), b = root(x.faces[1].tri); if (a !== b) a.up = b; }
  const crease = Math.cos(CREASE_DEG * Math.PI / 180), round = Math.cos(ROUND_DEG * Math.PI / 180), bends = new Map();
  for (const x of edges.values()) {
    if (x.faces.length !== 2) continue;
    const c = Math.abs(dot(x.faces[0].tri.n, x.faces[1].tri.n));
    x.c = c;
    if (c >= crease || c < round) continue;
    x.dir = unit(sub(V[x.j], V[x.i]));
    for (const f of x.faces) { const r = root(f.tri); if (!bends.has(r)) bends.set(r, []); bends.get(r).push(x); }
  }
  const curved = (x) => x.faces.every((f) => bends.get(root(f.tri)).some((o) => o !== x && Math.abs(dot(o.dir, x.dir)) > 0.9));
  const out = [];
  for (const x of edges.values()) {
    const a = V[x.i], b = V[x.j];
    if (x.faces.length === 1) { out.push({ a, b, pen: PEN.outline }); continue; }
    if (x.faces.length > 2) { if (x.faces.some((f) => Math.abs(dot(f.tri.n, x.faces[0].tri.n)) < crease)) out.push({ a, b, pen: PEN.crease }); continue; }
    // an outline: both faces lie on the same side of the plane through the eye and the edge (whichever way they are wound)
    const n = unit(cross(sub(b, a), sub(eye, a))), s = x.faces.map((f) => dot(n, sub(V[f.opp], a)));
    if (s[0] * s[1] > 1e-12) { out.push({ a, b, pen: PEN.outline }); continue; }
    if (x.c < crease && !(x.c >= round && curved(x))) out.push({ a, b, pen: PEN.crease });
  }
  return out;
}

/** The part(s) of a segment kept by one convex set of planes → [t0, t1] or null. */
function span(a, b, planes, eps) {
  let t0 = 0, t1 = 1;
  for (const q of planes) {
    const fa = dot(q.n, a) + q.c + eps, fb = dot(q.n, b) + q.c + eps;
    if (fa < 0 && fb < 0) return null;
    if (fa < 0) t0 = Math.max(t0, fa / (fa - fb)); else if (fb < 0) t1 = Math.min(t1, fa / (fa - fb));
  }
  return t1 - t0 > 1e-9 ? [t0, t1] : null;
}
/** Intervals [t0, t1] joined where they touch. */
function union(list) {
  list.sort((a, b) => a[0] - b[0]);
  const out = [];
  for (const [a, b] of list) { const last = out[out.length - 1]; if (last && a <= last[1] + 1e-9) last[1] = Math.max(last[1], b); else out.push([a, b]); }
  return out;
}
/** A polygon (3D) cut to the side f ≥ 0. */
function clipPoly(poly, f) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length], fp = f(p), fq = f(q);
    if (fp >= 0) out.push(p);
    if ((fp >= 0) !== (fq >= 0)) out.push(lerp(p, q, fp / (fp - fq)));
  }
  return out.length >= 3 ? out : [];
}
/** A polygon with a convex cell taken out of it → the pieces left. */
function subtract(poly, cell) {
  const out = [];
  let rest = poly;
  for (const q of cell) {
    if (!rest.length) break;
    const outside = clipPoly(rest, (p) => -(dot(q.n, p) + q.c) - 1e-5);
    if (outside.length) out.push(outside);
    rest = clipPoly(rest, (p) => dot(q.n, p) + q.c + 1e-5);
  }
  return out;
}
/** Segments joined end to end into loops. */
function chain(segs) {
  const key = (p) => Math.round(p[0] / 2e-4) + ',' + Math.round(p[1] / 2e-4) + ',' + Math.round(p[2] / 2e-4);
  const ends = new Map();
  segs.forEach(([a, b], i) => { for (const [p, q] of [[a, b], [b, a]]) { const k = key(p); if (!ends.has(k)) ends.set(k, []); ends.get(k).push({ i, to: q }); } });
  const used = new Set(), loops = [];
  for (let s = 0; s < segs.length; s++) {
    if (used.has(s)) continue;
    used.add(s);
    const loop = [segs[s][0]];
    let cur = segs[s][1];
    while (key(cur) !== key(loop[0])) {
      loop.push(cur);
      const next = (ends.get(key(cur)) || []).find((o) => !used.has(o.i));
      if (!next) break;
      used.add(next.i); cur = next.to;
    }
    if (loop.length >= 3) loops.push(loop);
  }
  return loops;
}

/** The cut faces of one element: per cell plane → { plane, loops (3D polygons), strokes: [[a, b]] }. */
function cuts(e, cells) {
  const V = e.verts, out = [];
  cells.forEach((cell, ci) => {
    const others = cells.filter((_, k) => k !== ci);
    cell.forEach((q) => {
      const segs = [];
      const d = V.map((p) => { const v = dot(q.n, p) + q.c; return Math.abs(v) < 1e-6 ? 1e-6 : v; });   // a corner on the plane counts as kept
      for (const t of e.tris) {
        const pts = [];
        for (let k = 0; k < 3; k++) { const i = t.c[k], j = t.c[(k + 1) % 3]; if ((d[i] < 0) !== (d[j] < 0)) pts.push(lerp(V[i], V[j], d[i] / (d[i] - d[j]))); }
        if (pts.length === 2) segs.push(pts);
      }
      if (!segs.length) return;
      const own = cell.filter((o) => o !== q);
      let loops = chain(segs).map((l) => own.reduce((poly, o) => (poly.length ? clipPoly(poly, (p) => dot(o.n, p) + o.c + 1e-7) : poly), l)).filter((l) => l.length);
      // strokes: where the surface is cut, and where the cut face ends at another side of the same box
      const raw = segs.map(([a, b]) => [a, b, false]);
      for (const l of loops) for (let i = 0; i < l.length; i++) { const a = l[i], b = l[(i + 1) % l.length]; if (own.some((o) => Math.abs(dot(o.n, a) + o.c) < 2e-6 && Math.abs(dot(o.n, b) + o.c) < 2e-6)) raw.push([a, b, true]); }
      const strokes = [];
      for (const [a, b, seam] of raw) {
        const mine = span(a, b, own, 1e-6);
        if (!mine) continue;
        let kept = [mine];
        for (const other of others) {
          // strictly inside another cell: not a cut there (for the box's own edge, a side the two cells share counts as inside)
          const same = (o) => seam && cell.some((m) => Math.abs(dot(o.n, m.n) - 1) < 1e-9 && Math.abs(o.c - m.c) < 1e-6);
          let gone = [0, 1];
          for (const o of other) { const s = gone && span(a, b, [o], same(o) ? 1e-5 : -1e-5); gone = s ? [Math.max(gone[0], s[0]), Math.min(gone[1], s[1])] : null; if (gone && !(gone[1] > gone[0])) gone = null; }
          if (gone) kept = kept.flatMap(([x, y]) => [[x, Math.min(y, gone[0])], [Math.max(x, gone[1]), y]].filter(([m, n]) => n - m > 1e-9));
        }
        for (const [x, y] of kept) strokes.push([lerp(a, b, x), lerp(a, b, y)]);
      }
      for (const other of others) loops = loops.flatMap((l) => subtract(l, other));
      out.push({ plane: q, loops, strokes });
    });
  });
  return out;
}

export function view3dLines({ parts, camera, w, h, planes = [], groups = null, near = 0.05 }) {
  const { elements, tris } = gather(parts);
  const eye = camera.eye, { right, up, fwd } = cameraBasis(camera.dir);
  const f = (h / 2) / Math.tan(camera.fov * Math.PI / 360);   // mm on the page at 1 m, 1 m ahead
  const cells = planes.length ? (groups || [planes.map((_, i) => i)]).map((g) => g.map((i) => planes[i])) : [];
  const toCam = (p) => { const d = sub(p, eye); return [dot(d, right), dot(d, up), dot(d, fwd)]; };
  const project = (c) => [f * c[0] / c[2], f * c[1] / c[2], -1 / c[2]];
  const hw = w / 2, hh = h / 2;

  // ---- the faces that hide: a bin grid over the frame
  const NX = 256, NY = Math.max(8, Math.min(512, Math.round(256 * h / w))), bins = Array.from({ length: NX * NY }, () => []);
  const bx = (x) => Math.max(0, Math.min(NX - 1, Math.floor((x + hw) / w * NX))), by = (y) => Math.max(0, Math.min(NY - 1, Math.floor((y + hh) / h * NY)));
  /** A flat face: loops of camera-space points, its plane given by a camera-space normal and point. */
  const occlude = (loops3, n, p0) => {
    const k = dot(n, p0);
    if (Math.abs(k) < 1e-9) return;   // edge-on: covers nothing
    const loops = [];
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, z0 = Infinity;
    for (const poly of loops3) {
      const clipped = clipPoly(poly, (p) => p[2] - near);
      if (!clipped.length) continue;
      const flat = [];
      for (const c of clipped) { const q = project(c); flat.push(q[0], q[1]); x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); z0 = Math.min(z0, q[2]); }
      loops.push(flat);
    }
    if (!loops.length || x1 < -hw || x0 > hw || y1 < -hh || y0 > hh) return;
    const o = { loops, x0, y0, x1, y1, z0, a: -n[0] / (f * k), b: -n[1] / (f * k), c: -n[2] / k };
    for (let j = by(y0); j <= by(y1); j++) for (let i = bx(x0); i <= bx(x1); i++) bins[j * NX + i].push(o);
  };
  const covers = (o, x, y) => {
    if (o.loops.length === 1 && o.loops[0].length === 6) {   // a triangle, its own edges counted in (so a line cannot slip between two)
      const [ax, ay, cx, cy, ex, ey] = o.loops[0];
      const s = (cx - ax) * (y - ay) - (cy - ay) * (x - ax), t = (ex - cx) * (y - cy) - (ey - cy) * (x - cx), u = (ax - ex) * (y - ey) - (ay - ey) * (x - ex);
      return (s >= -1e-7 && t >= -1e-7 && u >= -1e-7) || (s <= 1e-7 && t <= 1e-7 && u <= 1e-7);
    }
    let inside = false;
    for (const l of o.loops) for (let i = 0, j = l.length - 2; i < l.length; j = i, i += 2) {
      const ax = l[i], ay = l[i + 1], cx = l[j], cy = l[j + 1];
      if ((ay > y) !== (cy > y) && x < ax + (cx - ax) * (y - ay) / (cy - ay)) inside = !inside;
    }
    return inside;
  };
  let last = null;   // the face that hid the point before: it usually hides the next one too
  const hidden = (x, y, z) => {
    const tol = Math.max(0.004, -0.0008 / z) * z * z;   // 4 mm, or 0.08 % of the distance
    if (last && x >= last.x0 && x <= last.x1 && y >= last.y0 && y <= last.y1 && last.a * x + last.b * y + last.c < z - tol && covers(last, x, y)) return true;
    for (const o of bins[by(y) * NX + bx(x)]) {
      if (o.z0 >= z - tol) return false;   // sorted by their nearest point: none after this is nearer
      if (x < o.x0 || x > o.x1 || y < o.y0 || y > o.y1) continue;
      if (o.a * x + o.b * y + o.c < z - tol && covers(o, x, y)) { last = o; return true; }
    }
    return false;
  };

  const caps = [], edges = [];
  for (const e of elements) {
    const C = e.verts.map(toCam);
    if (!e.pale) for (const t of e.tris) {
      const n3 = [dot(t.n, right), dot(t.n, up), dot(t.n, fwd)];
      if (!cells.length) { occlude([t.c.map((i) => C[i])], n3, C[t.c[0]]); continue; }
      for (const cell of cells) {
        let poly = t.c.map((i) => e.verts[i]);
        for (const q of cell) poly = poly.length ? clipPoly(poly, (p) => dot(q.n, p) + q.c) : poly;
        if (!poly.length) continue;
        const pc = poly.map(toCam);
        for (let k = 1; k + 1 < pc.length; k++) occlude([[pc[0], pc[k], pc[k + 1]]], n3, pc[0]);
      }
    }
    for (const x of featureEdges(e, eye)) {
      const pen = e.pale ? PEN.pale : x.pen;
      if (!cells.length) { edges.push([x.a, x.b, pen]); continue; }
      const kept = [];
      for (const cell of cells) { const s = span(x.a, x.b, cell, 1e-6); if (s) kept.push(s); }
      for (const [t0, t1] of union(kept)) edges.push([lerp(x.a, x.b, t0), lerp(x.a, x.b, t1), pen]);
    }
    if (cells.length) for (const cut of cuts(e, cells)) {
      for (const [a, b] of cut.strokes) edges.push([a, b, e.pale ? PEN.pale : PEN.outline]);
      // a cut face is seen only from the side that was cut away
      if (e.pale || !cut.loops.length || dot(cut.plane.n, eye) + cut.plane.c >= 0) continue;
      const n = cut.plane.n, n3 = [dot(n, right), dot(n, up), dot(n, fwd)], loops = cut.loops.map((l) => l.map(toCam));
      occlude(loops, n3, loops[0][0]);
      caps.push(loops);
    }
  }
  for (const b of bins) b.sort((p, q) => p.z0 - q.z0);

  // ---- the lines: near plane, frame, then what is in front of them
  const out = [], STEP = 0.2, MIN = 0.15;
  for (const [a3, b3, pen] of edges) {
    let a = toCam(a3), b = toCam(b3);
    if (a[2] < near && b[2] < near) continue;
    if (a[2] < near) a = lerp(a, b, (near - a[2]) / (b[2] - a[2])); else if (b[2] < near) b = lerp(b, a, (near - b[2]) / (a[2] - b[2]));
    const p = project(a), q = project(b);
    let t0 = 0, t1 = 1, gone = false;
    const dx = q[0] - p[0], dy = q[1] - p[1];
    for (const [s, r] of [[-dx, p[0] + hw], [dx, hw - p[0]], [-dy, p[1] + hh], [dy, hh - p[1]]]) {
      if (Math.abs(s) < 1e-12) { if (r < 0) gone = true; continue; }
      const u = r / s;
      if (s < 0) t0 = Math.max(t0, u); else t1 = Math.min(t1, u);
    }
    if (gone || !(t1 > t0)) continue;
    const L = Math.hypot(dx, dy) * (t1 - t0);
    if (L < MIN) continue;
    const at = (t) => lerp(p, q, t), seen = (t) => { const v = at(t); return !hidden(v[0], v[1], v[2]); };
    const n = Math.max(2, Math.ceil(L / STEP));
    const edge = (lo, hi, loSeen) => { for (let k = 0; k < 8; k++) { const mid = (lo + hi) / 2; if (seen(mid) === loSeen) lo = mid; else hi = mid; } return (lo + hi) / 2; };
    let from = null, was = false, prev = t0;
    for (let k = 0; k <= n; k++) {
      // sampled just inside the ends, so a line's end does not take the face that starts where it stops
      const t = t0 + (t1 - t0) * Math.min(1 - 1e-4, Math.max(1e-4, k / n)), v = seen(t);
      if (v && !was) from = k ? edge(prev, t, false) : t0;
      if (was && (!v || k === n)) {
        const to = v ? t1 : edge(prev, t, true), u = at(from), z = at(to);
        if (Math.hypot(z[0] - u[0], z[1] - u[1]) >= MIN) out.push([u[0], u[1], z[0], z[1], pen]);
      }
      was = v; prev = t;
    }
  }
  const fills = [];
  for (const loops of caps) {
    const flat = loops.map((l) => clipPoly(l, (p) => p[2] - near)).filter((l) => l.length).map((l) => {
      let poly = l.map((c) => { const q = project(c); return [q[0], q[1], 0]; });
      for (const side of [(v) => v[0] + hw, (v) => hw - v[0], (v) => v[1] + hh, (v) => hh - v[1]]) poly = poly.length ? clipPoly(poly, side) : poly;
      return poly.map((v) => [v[0], v[1]]);
    }).filter((l) => l.length >= 3);
    if (flat.length) fills.push(flat);
  }
  return { lines: joinLines(out), fills, tris };
}

/** Pieces on one line joined; a light piece under a heavy one of the same line is left out. */
export function joinLines(pieces) {
  const rails = new Map();
  for (const [x0, y0, x1, y1, pen] of pieces) {
    let dx = x1 - x0, dy = y1 - y0;
    const L = Math.hypot(dx, dy);
    if (!(L > 0)) continue;
    dx /= L; dy /= L;
    if (dx < -1e-9 || (Math.abs(dx) <= 1e-9 && dy < 0)) { dx = -dx; dy = -dy; }
    const angle = Math.round(Math.atan2(dy, dx) * 2000), off = Math.round((dx * y0 - dy * x0) * 20), key = angle + ':' + off;
    let r = rails.get(key);
    if (!r) rails.set(key, r = { d: [dx, dy], o: [x0, y0], by: [[], [], []] });
    const s = (x, y) => (x - r.o[0]) * r.d[0] + (y - r.o[1]) * r.d[1];
    const a = s(x0, y0), b = s(x1, y1);
    r.by[pen].push(a < b ? [a, b] : [b, a]);
  }
  const out = [];
  for (const r of rails.values()) {
    const joined = r.by.map((list) => {
      list.sort((a, b) => a[0] - b[0]);
      const m = [];
      for (const [a, b] of list) { const last = m[m.length - 1]; if (last && a <= last[1] + 0.1) last[1] = Math.max(last[1], b); else m.push([a, b]); }
      return m;
    });
    for (const pen of [PEN.crease, PEN.pale]) for (const heavy of pen === PEN.pale ? [...joined[PEN.outline], ...joined[PEN.crease]] : joined[PEN.outline]) joined[pen] = joined[pen].flatMap(([a, b]) => [[a, Math.min(b, heavy[0])], [Math.max(a, heavy[1]), b]].filter(([m, n]) => n - m > 0.1));
    joined.forEach((list, pen) => { for (const [a, b] of list) out.push([r.o[0] + r.d[0] * a, r.o[1] + r.d[1] * a, r.o[0] + r.d[0] * b, r.o[1] + r.d[1] * b, pen]); });
  }
  return out;
}

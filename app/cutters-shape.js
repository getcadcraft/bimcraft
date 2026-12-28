/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cutters-shape.js — the Cutting solid's shape as flat geometry (MW.375): its convex prisms, their slice by a plane, and what a
 * slice takes out of a drawn plan or section face. No DOM, no model writing: bin/test-bimcraft.mjs --cutters runs it in Node.
 *
 *   prismsOf(c, M) → [{ bottom: [[x, y, z]…], top: […] }]   the solid as convex prisms, in the axes M leads into
 *   slice(prism, o, n, ex, ey) → convex polygon [[u, v]…] | []   where the plane (point o, normal n) cuts it, in (ex, ey) coords
 *   slicesOf / outlinesOf(prism, o, n, ex, ey)                  the same as convex pieces / outlines; a solid's mesh (MW.1424) too
 *   shadow(prism, ex, ey) → convex polygon                      the whole prism projected on (ex, ey)
 *   cutFlat(polys, cuts) → polys less every convex cut · cutPaths(paths, cuts) → the parts of polylines outside every cut
 *   solidsByHost(w, storey) → Map(element id → [prisms in that storey's axes]) of what changes it now; each says its mode ('cut',
 *                             'keep' with its group, or 'add': the written projection's own mesh, with its layer)
 *   joinRow(row, key, f, hatch) → a drawn wall row (plan: key 'pieces'; section: 'loops') with solids added (joined to their layer
 *                             without a seam), kept inside and cut out, in that order (MW.1522)
 *   featuresOf(prisms, o, n, ex, ey) → f = { adds: [{ layer, polys }], keeps: [polys], cuts: [polys] } where that plane cuts them
 *   cutSectionFaces(view, byKey, cut, dir, hatch) → the section view with the walls' analytic cut faces changed by the solids
 */
import { subtractConvex, segmentOutside } from './walls/layerjoin.js';
import { wallPlanEdges } from './wall-plan-graphics.js';   // MW.1522
import { apply4, inv4, mul4 } from './ifc-util.js';
import { profilePoints, readCutters, cutterFrame, worldTris, CUTTER_OPEN_PSET } from './cutters-model.js';
import { sectionLoops, sectionPieces } from './cutters-solid.js';

export const ROUND_SIDES = 32;
const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Convex hull, counter-clockwise. */
export function hull(points) {
  const P = points.map((p) => [p[0], p[1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (P.length < 3) return [];
  const half = (list) => { const h = []; for (const p of list) { while (h.length > 1 && cross(h[h.length - 2], h[h.length - 1], p) <= 1e-9) h.pop(); h.push(p); } h.pop(); return h; };
  const out = [...half(P), ...half(P.slice().reverse())];
  return out.length >= 3 ? out : [];
}
const isConvex = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const z = cross(p[i], p[(i + 1) % p.length], p[(i + 2) % p.length]); if (Math.abs(z) < 1e-9) continue; if (!s) s = Math.sign(z); else if (Math.sign(z) !== s) return false; } return true; };
/** A counter-clockwise outline as convex pieces (itself, or ear-clipped triangles). */
function convexParts(p) {
  if (isConvex(p)) return [p];
  const rest = p.slice(), out = [];
  const inTri = (q, a, b, c) => cross(a, b, q) > 1e-9 && cross(b, c, q) > 1e-9 && cross(c, a, q) > 1e-9;
  for (let guard = 0; rest.length > 3 && guard < 500; guard++) {
    let cut = false;
    for (let i = 0; i < rest.length && !cut; i++) {
      const a = rest[(i + rest.length - 1) % rest.length], b = rest[i], c = rest[(i + 1) % rest.length];
      if (cross(a, b, c) <= 1e-9 || rest.some((q) => q !== a && q !== b && q !== c && inTri(q, a, b, c))) continue;
      out.push([a, b, c]); rest.splice(i, 1); cut = true;
    }
    if (!cut) break;
  }
  if (rest.length === 3) out.push(rest);
  return out;
}
/** The solid's outline in its own X/Y, counter-clockwise (a cylinder as a polygon of ROUND_SIDES sides). */
export function outlineOf(c) {
  if (c.shape !== 'cylinder') return profilePoints(c);
  return Array.from({ length: ROUND_SIDES }, (_, i) => { const a = (i / ROUND_SIDES) * 2 * Math.PI; return [Math.cos(a) * c.diameter / 2, Math.sin(a) * c.diameter / 2]; });
}
export function prismsOf(c, M) {
  if (c.shape === 'solid') {   // MW.1424: the source's triangles; bottom holds its corners for the boxes and shadows
    if (!c.mesh.length) return [];
    const tris = c.mesh.map((t) => t.map((p) => apply4(M, p[0], p[1], p[2])));
    return [{ solid: true, missing: c.solid.problem === 'missing', tris, bottom: tris.flat(), top: [] }];
  }
  return convexParts(outlineOf(c)).map((p) => ({ bottom: p.map((q) => apply4(M, q[0], q[1], 0)), top: p.map((q) => apply4(M, q[0], q[1], c.height)) }));
}
const edgesOf = (pr) => pr.bottom.flatMap((b, i) => { const j = (i + 1) % pr.bottom.length; return [[b, pr.bottom[j]], [pr.top[i], pr.top[j]], [b, pr.top[i]]]; });
/** Where the plane cuts one piece of the solid, as convex polygons: one for a prism, several for a solid's mesh. */
export function slicesOf(pr, o, n, ex, ey) {
  if (pr.solid) return pr.missing ? [] : sectionPieces(pr.tris, o, n, ex, ey);
  const one = slice(pr, o, n, ex, ey);
  return one.length >= 3 ? [one] : [];
}
/** The same cut as outlines (holes and hollows kept), for drawing. */
export function outlinesOf(pr, o, n, ex, ey) {
  return pr.solid ? (pr.missing ? [] : sectionLoops(pr.tris, o, n, ex, ey)) : slicesOf(pr, o, n, ex, ey);
}
export function slice(pr, o, n, ex, ey) {
  const d = (p) => dot3([p[0] - o[0], p[1] - o[1], p[2] - o[2]], n), pts = [];
  for (const [a, b] of edgesOf(pr)) {
    const da = d(a), db = d(b);
    if ((da > 1e-7 && db > 1e-7) || (da < -1e-7 && db < -1e-7)) continue;
    const t = Math.abs(da - db) < 1e-9 ? 0 : da / (da - db);
    for (const s of Math.abs(da - db) < 1e-9 ? [0, 1] : [t]) pts.push([0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * s));
  }
  return hull(pts.map((p) => [dot3(p, ex), dot3(p, ey)]));
}
export const shadow = (pr, ex, ey) => hull([...pr.bottom, ...pr.top].map((p) => [dot3(p, ex), dot3(p, ey)]));

const box = (p) => p.reduce((b, q) => [Math.min(b[0], q[0]), Math.min(b[1], q[1]), Math.max(b[2], q[0]), Math.max(b[3], q[1])], [Infinity, Infinity, -Infinity, -Infinity]);
const meet = (a, b) => a[0] < b[2] - 1e-6 && b[0] < a[2] - 1e-6 && a[1] < b[3] - 1e-6 && b[1] < a[3] - 1e-6;
export function cutFlat(polys, cuts) {
  let list = polys;
  for (const c of cuts) {
    if (c.length < 3) continue;
    const cb = box(c), next = [];
    for (const p of list) { if (meet(box(p), cb)) next.push(...subtractConvex(p, c)); else next.push(p); }
    list = next;
  }
  return list;
}
export function cutPaths(paths, cuts) {
  let list = paths;
  for (const c of cuts) {
    if (c.length < 3) continue;
    const next = [];
    for (const path of list) for (let i = 0; i + 1 < path.length; i++) next.push(...segmentOutside([path[i], path[i + 1]], c));
    list = next;
  }
  return list;
}

// ---------------------------------------------------------------------------------------------------------------- MW.1522
const ccw = (p) => { let a = 0; for (let i = 0; i < p.length; i++) a += p[i][0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * p[i][1]; return a < 0 ? p.slice().reverse() : p; };
/** A polygon within a convex one (counter-clockwise). */
function within(poly, clip) {
  let out = poly;
  for (let i = 0; i < clip.length && out.length; i++) {
    const a = clip[i], b = clip[(i + 1) % clip.length], next = [];
    for (let k = 0; k < out.length; k++) {
      const p = out[k], q = out[(k + 1) % out.length], dp = cross(a, b, p), dq = cross(a, b, q);
      if (dp >= -1e-9) next.push(p);
      if ((dp > 1e-9 && dq < -1e-9) || (dp < -1e-9 && dq > 1e-9)) { const t = dp / (dp - dq); next.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
    }
    out = next;
  }
  return out;
}
const areaOf = (p) => Math.abs(p.reduce((a, q, i) => a + q[0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * q[1], 0)) / 2;
export const keepFlat = (polys, keep) => polys.flatMap((p) => keep.map((c) => within(p, ccw(c)))).filter((p) => p.length >= 3 && areaOf(p) > 1e-3);
/** The parts of polylines inside any of the convex pieces. */
export function keepPaths(paths, keep) {
  const out = [];
  for (const path of paths) for (let i = 0; i + 1 < path.length; i++) {
    const p = path[i], q = path[i + 1];
    for (const raw of keep) {
      const c = ccw(raw);
      let t0 = 0, t1 = 1;
      for (let k = 0; k < c.length && t0 < t1; k++) {
        const a = c[k], b = c[(k + 1) % c.length], dp = cross(a, b, p), dq = cross(a, b, q);
        if (dp < -1e-9 && dq < -1e-9) t1 = -1;
        else if (dp < -1e-9) t0 = Math.max(t0, dp / (dp - dq));
        else if (dq < -1e-9) t1 = Math.min(t1, dp / (dp - dq));
      }
      if (t1 - t0 > 1e-7) out.push([t0, t1].map((t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]));
    }
  }
  return out;
}
/** The outline of the union of polygons, as closed rings. */
export function unionRings(polys) {
  if (polys.length < 2) return polys;
  const rings = [], open = [];
  const same = (a, b) => Math.abs(a[0] - b[0]) < 0.05 && Math.abs(a[1] - b[1]) < 0.05;
  for (const e of wallPlanEdges([{ pieces: polys }])) if (e.length > 2) rings.push(e); else open.push(e);
  while (open.length) {
    const [a, b] = open.pop(), ring = [a, b];
    for (let guard = 0; guard < 10000; guard++) {
      const end = ring[ring.length - 1];
      if (ring.length > 2 && same(end, ring[0])) { ring.pop(); break; }
      const i = open.findIndex((e) => same(e[0], end) || same(e[1], end));
      if (i < 0) break;
      const [e] = open.splice(i, 1);
      ring.push(same(e[0], end) ? e[1] : e[0]);
    }
    if (ring.length >= 3) rings.push(ring);
  }
  return rings;
}
export function featuresOf(prisms, o, n, ex, ey) {
  const f = { adds: [], keeps: [], cuts: [] }, keeps = new Map();
  for (const pr of prisms) {
    const polys = slicesOf(pr, o, n, ex, ey);
    if (pr.mode === 'add') { if (polys.length) f.adds.push({ layer: pr.layer, polys }); }
    else if (pr.mode === 'keep') { if (!keeps.has(pr.group)) keeps.set(pr.group, []); keeps.get(pr.group).push(...polys); }   // none here: nothing is kept
    else f.cuts.push(...polys);
  }
  f.keeps = [...keeps.values()];
  return f;
}
export const changes = (f) => f.adds.length + f.keeps.length + f.cuts.length > 0;
export function joinRow(row, key, f, hatch) {
  const out = { ...row };
  let faces = row[key] || [], layers = row.layers?.map((l) => ({ ...l })), lines = (row.boundaries || []).map((b) => ({ ...b }));
  for (const a of f.adds) {
    faces = [...cutFlat(faces, a.polys), ...a.polys];
    if (!layers) continue;
    const mine = layers.find((l) => l.index === a.layer) || layers.reduce((x, l) => (!x || l.polys.length > x.polys.length ? l : x), null);
    for (const l of layers) l.polys = cutFlat(l.polys, a.polys);
    for (const b of lines) b.paths = cutPaths(b.paths || [], a.polys);
    if (!mine) continue;
    mine.polys = [...mine.polys, ...a.polys];
    // where the added material lies against another layer a line parts them; against its own layer there is none
    const rings = unionRings(mine.polys).map((r) => [...r, r[0]]);
    lines.push({ added: true, paths: keepPaths(rings, a.polys.map((p) => grown(p, 0.5))) });
  }
  for (const k of f.keeps) {
    faces = keepFlat(faces, k);
    if (layers) for (const l of layers) l.polys = keepFlat(l.polys, k);
    for (const b of lines) b.paths = keepPaths(b.paths || [], k);
  }
  if (f.cuts.length) {
    faces = cutFlat(faces, f.cuts);
    if (layers) for (const l of layers) l.polys = cutFlat(l.polys, f.cuts);
    for (const b of lines) b.paths = cutPaths(b.paths || [], f.cuts);
  }
  out[key] = faces;
  if (layers) {
    out.layers = layers.map((l) => ({ ...l, hatch: l.hatch?.length || (l.fill && l.fill !== 'none' && hatch) ? (row.layers.some((x) => x.index === l.index && x.hatch?.length) && hatch ? l.polys.flatMap((p) => hatch(p, l)) : []) : [] }));
    out.boundaries = lines.filter((b) => b.paths.length);
  }
  return out;
}
/** A convex polygon grown by d round its middle (so that its own edges count as inside it). */
function grown(p, d) {
  const c = [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];
  return p.map((q) => { const L = Math.hypot(q[0] - c[0], q[1] - c[1]) || 1; return [c[0] + (q[0] - c[0]) * (1 + d * 1.5 / L), c[1] + (q[1] - c[1]) * (1 + d * 1.5 / L)]; });
}

/** A written projection's mesh in the axes `I` leads into (from the world), as a prism. */
export function addedPrism(w, o, I) {
  const tris = worldTris(w, o.id).map((t) => t.map((p) => apply4(I, p[0], p[1], p[2])));
  if (!tris.length) return null;
  const layer = w.readPset(o.id, CUTTER_OPEN_PSET)?.Layer;
  return { solid: true, mode: 'add', layer: layer === undefined || layer === '' ? null : Number(layer), tris, bottom: tris.flat(), top: [] };
}
export function solidsByHost(w, storey) {
  const out = new Map(), list = readCutters(w);
  if (!list.length) return out;
  const I = inv4(w.storeyWorld(storey));
  const put = (host, items) => { if (!out.has(host)) out.set(host, []); out.get(host).push(...items); };
  for (const c of list) {
    if (c.mode === 'add') { for (const o of c.openings) if (o.added) { const pr = addedPrism(w, o, I); if (pr) put(o.host, [pr]); } }
    if (!c.openings.some((o) => !o.added)) continue;
    const pr = prismsOf(c, mul4(I, cutterFrame(w, c))).map((p) => ({ ...p, mode: c.mode === 'keep' ? 'keep' : 'cut', group: c.guid }));
    for (const o of c.openings) if (!o.added) put(o.host, pr);
  }
  return out;
}
/** A section's cut faces: x = along the view (right), y = up; `cut.o` the plane's point, `dir` the way it looks (plan). */
export function cutSectionFaces(view, byKey, cut, dir, hatch) {
  if (!cut || !byKey?.size || !view.cuts?.some((c) => byKey.has(c.key))) return view;
  const right = [dir[1], -dir[0], 0], up = [0, 0, 1], n = [dir[0], dir[1], 0], o = [cut.o[0], cut.o[1], 0];
  const solidNow = [];   // the added parts of cut faces: what lies behind them is not seen through them
  const cuts = view.cuts.map((c) => {
    const f = featuresOf(byKey.get(c.key) || [], o, n, right, up);
    if (c.source !== 'authored-wall') f.adds = [];   // a face cut from the mesh has what was added in it already
    if (!changes(f)) return c;
    const row = joinRow(c, 'loops', f, hatch);
    if (f.adds.length) {
      for (const a of f.adds) solidNow.push(...a.polys);
      row.loops = unionRings(row.loops);   // one outline: no seam between the wall and what was added
    }
    return row;
  });
  const lines = solidNow.length && view.lines ? view.lines.flatMap((l) => cutPaths([[[l[0], l[1]], [l[2], l[3]]]], solidNow).map(([p, q]) => [p[0], p[1], q[0], q[1], ...l.slice(4)])) : view.lines;
  return { ...view, ...(lines ? { lines } : {}), cuts: cuts.filter((c) => c.loops.length) };
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mass-cage-tools.js: the freeform editing tools of a mass (MW.1366). No DOM. Each takes a cage (mass-cage.js) and returns a NEW
 * checked cage (closed, not crossing itself) or throws { key: 'model.err.massfree.*' }; the old cage is never touched.
 *
 *   extrude(cage, faces, d)                 the picked faces move out by d (in when d < 0), new side faces round them; d = 0 nothing
 *   inset(cage, faces, d, { region })       an inner face with edges d inside the old ones; region: adjacent picks inset as one
 *   taper(cage, faces, { percent | angle }) picked faces scaled about their middle in their own plane
 *   move(cage, { faces | edges | points }, delta)  -> { cage, split }  split = faces cut into triangles because they would bend
 *   splitFaces(cage, faces)                 each n-sided face into n four-sided ones; neighbors take the new points
 *   toggleSharp(cage, edges)                sharp on / off
 *   setLevel(cage, level)                   smoothing rounds 0..3; the first time, the ground ring is made sharp
 *   selPoints(cage, sel)                    the point indices a selection holds
 *   sel: faces = indices, edges = keys 'a,b' (mass-cage.js ek), points = indices
 */
import {
  sub, add, mul, dot, cross, len, unit, avg, ek, refuse, areaVector, isFlat, cloneCage, edgeMap, checkCage, trisOf, zRange,
  limitFaceCount, MAX_LEVEL, MAX_LIMIT_FACES, compact,
} from './mass-cage.js';

const picked = (cage, faces) => {
  const list = [...new Set(faces || [])].filter((i) => Number.isInteger(i) && cage.f[i]);
  if (!list.length) refuse('model.err.massfree.pick');
  return list;
};
const normalOf = (c, fi) => unit(areaVector(c.f[fi].map((i) => c.v[i])));

/** Connected groups of the picked faces (sharing an edge); alone: every face for itself. */
function regions(c, faces, together) {
  if (!together) return faces.map((f) => [f]);
  const E = edgeMap(c), left = new Set(faces), out = [];
  while (left.size) {
    const first = left.values().next().value, group = [first];
    left.delete(first);
    for (let k = 0; k < group.length; k++) {
      const loop = c.f[group[k]];
      loop.forEach((a, i) => { for (const g of E.get(ek(a, loop[(i + 1) % loop.length])).faces) if (left.has(g)) { left.delete(g); group.push(g); } });
    }
    out.push(group);
  }
  return out;
}
/** The directed edges round a group of faces: [a, b, face] where the neighbor across is not in the group. */
function rim(c, group) {
  const inside = new Set();
  for (const fi of group) c.f[fi].forEach((a, i) => inside.add(a + '>' + c.f[fi][(i + 1) % c.f[fi].length]));
  const out = [];
  for (const fi of group) c.f[fi].forEach((a, i) => { const b = c.f[fi][(i + 1) % c.f[fi].length]; if (!inside.has(b + '>' + a)) out.push([a, b, fi]); });
  return out;
}
/** New points for the rim of a group (from move(i)), the group's faces remapped onto them, a ring of four-sided faces between. */
function ringed(c, group, moveAll, movedPoint) {
  const edges = rim(c, group), map = new Map(), onRim = new Set(edges.flatMap((e) => [e[0], e[1]]));
  for (const i of onRim) map.set(i, c.v.push(movedPoint(i)) - 1);
  if (moveAll) for (const i of new Set(group.flatMap((fi) => c.f[fi]))) if (!onRim.has(i)) c.v[i] = movedPoint(i);
  const sharp = new Set(c.crease.map(([a, b]) => ek(a, b)));
  // sharp edges inside the group travel with it
  c.crease = c.crease.map(([a, b]) => (map.has(a) && map.has(b) && !edges.some((e) => ek(e[0], e[1]) === ek(a, b)) && group.some((fi) => c.f[fi].includes(a) && c.f[fi].includes(b)) ? [map.get(a), map.get(b)] : [a, b]));
  for (const fi of group) c.f[fi] = c.f[fi].map((i) => map.get(i) ?? i);
  for (const [a, b] of edges) {
    c.f.push([a, b, map.get(b), map.get(a)]);
    if (sharp.has(ek(a, b))) c.crease.push([map.get(a), map.get(b)]);
  }
}

export function extrude(cage, faces, d) {
  const c = cloneCage(cage), list = picked(c, faces);
  if (!Number.isFinite(d)) refuse('model.err.massfree.value');
  if (Math.abs(d) < 0.5) return c;
  for (const group of regions(cage, list, true)) {
    const normals = group.map((fi) => normalOf(c, fi));
    const at = new Map();
    group.forEach((fi, k) => { for (const i of c.f[fi]) { if (!at.has(i)) at.set(i, []); if (!at.get(i).some((n) => dot(n, normals[k]) > 0.9999)) at.get(i).push(normals[k]); } });
    ringed(c, group, true, (i) => {
      const ns = at.get(i), m = unit(ns.reduce(add, [0, 0, 0]));
      return add(c.v[i], mul(m, d / Math.max(0.25, ns.reduce((s, n) => s + dot(m, n), 0) / ns.length)));
    });
  }
  return checkCage(compact(c));
}

export function inset(cage, faces, d, { region = false } = {}) {
  const c = cloneCage(cage), list = picked(c, faces);
  if (!(d > 0.5)) refuse('model.err.massfree.value');
  for (const group of regions(cage, list, region)) {
    const edges = rim(c, group), n = unit(group.reduce((s, fi) => add(s, areaVector(c.f[fi].map((i) => c.v[i]))), [0, 0, 0]));
    const into = new Map(), out = new Map();
    for (const [a, b] of edges) {
      const dir = unit(sub(c.v[b], c.v[a])), inward = unit(cross(normalOf(c, edges.find((e) => e[0] === a && e[1] === b)[2]), dir));
      if (!into.has(b)) into.set(b, []); into.get(b).push(inward);
      if (!out.has(a)) out.set(a, []); out.get(a).push(inward);
    }
    const moved = new Map();
    for (const i of new Set(edges.flatMap((e) => [e[0], e[1]]))) {
      const list2 = [...(into.get(i) || []), ...(out.get(i) || [])];
      if (list2.length !== 2) refuse('model.err.massfree.inset');   // the group pinches at this point
      const [p, q] = list2, k = 1 + dot(p, q);
      if (k < 0.02) refuse('model.err.massfree.inset');
      moved.set(i, add(c.v[i], mul(add(p, q), d / k)));   // where the two offset edges meet
    }
    for (const [a, b] of edges) if (!(dot(sub(moved.get(b), moved.get(a)), sub(c.v[b], c.v[a])) > 0)) refuse('model.err.massfree.inset');
    const before = group.map((fi) => normalOf(c, fi));
    ringed(c, group, false, (i) => moved.get(i));
    group.forEach((fi, k) => {
      const P = c.f[fi].map((i) => c.v[i]), a = areaVector(P);
      if (!(dot(a, before[k]) > 200) || selfCrossing(P, before[k])) refuse('model.err.massfree.inset');
    });
    void n;
  }
  try { return checkCage(compact(c)); } catch (e) { return refuse(e.key === 'model.err.massfree.open' ? e.key : 'model.err.massfree.inset'); }
}
function selfCrossing(P, n) {
  const ax = Math.abs(n[0]) > 0.7 ? [1, 2] : Math.abs(n[1]) > 0.7 ? [0, 2] : [0, 1];
  const Q = P.map((p) => [p[ax[0]], p[ax[1]]]), o = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
  for (let i = 0; i < Q.length; i++) for (let j = i + 2; j < Q.length; j++) {
    if (i === 0 && j === Q.length - 1) continue;
    const a = Q[i], b = Q[(i + 1) % Q.length], c = Q[j], d = Q[(j + 1) % Q.length];
    if (o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0) return true;
  }
  return false;
}

/** The middle of the area of a group of faces. */
function middle(c, group) {
  let w = 0, s = [0, 0, 0];
  for (const tri of trisOf({ v: c.v, f: group.map((fi) => c.f[fi]) })) { const A = len(cross(sub(tri[1], tri[0]), sub(tri[2], tri[0]))); w += A; s = add(s, mul(avg(tri), A)); }
  return mul(s, 1 / (w || 1));
}
export function taper(cage, faces, { percent, angle } = {}) {
  const c = cloneCage(cage), list = picked(c, faces);
  if (percent === undefined && !(Number.isFinite(angle) && Math.abs(angle) < 89)) refuse('model.err.massfree.value');
  if (percent !== undefined && !(percent >= 1 && percent <= 1000)) refuse('model.err.massfree.taper');
  for (const group of regions(cage, list, true)) {
    const mid = middle(cage, group), verts = new Set(group.flatMap((fi) => cage.f[fi]));
    let s = percent / 100;
    if (percent === undefined) {
      // the neighbors' sides lean by the angle: each side moves in by its height times the tangent
      const n = unit(group.reduce((a, fi) => add(a, areaVector(cage.f[fi].map((i) => cage.v[i]))), [0, 0, 0]));
      const depths = [];
      for (const e of edgeMap(cage).values()) if (verts.has(e.a) !== verts.has(e.b)) depths.push(Math.abs(dot(sub(cage.v[e.a], cage.v[e.b]), n)));
      const H = depths.length ? depths.reduce((a, b) => a + b, 0) / depths.length : 0;
      const area = group.reduce((a, fi) => a + len(areaVector(cage.f[fi].map((i) => cage.v[i]))) / 2, 0);
      const peri = rim(cage, group).reduce((a, [p, q]) => a + len(sub(cage.v[q], cage.v[p])), 0);
      s = 1 - H * Math.tan(angle * Math.PI / 180) / (2 * area / peri);
      if (!(s >= 0.01)) refuse('model.err.massfree.taper');
    }
    for (const i of verts) c.v[i] = add(mid, mul(sub(cage.v[i], mid), s));
  }
  return checkCage(splitBent(c).cage);
}

export function selPoints(cage, { faces = [], edges = [], points = [] } = {}) {
  return [...new Set([...faces.flatMap((i) => cage.f[i] || []), ...edges.flatMap((k) => k.split(',').map(Number)), ...points])].filter((i) => cage.v[i]);
}
/** A face of four or more sides that is no longer flat is cut into triangles along its shorter diagonals. */
function splitBent(c) {
  let split = 0;
  const f = [];
  for (const loop of c.f) {
    const P = loop.map((i) => c.v[i]);
    if (loop.length < 4 || isFlat(P, 1)) { f.push(loop); continue; }
    split++;
    const rest = loop.slice();
    while (rest.length > 3) {
      // cut off the corner whose closing diagonal is shortest
      let best = 0, bl = Infinity;
      for (let k = 0; k < rest.length; k++) { const l = len(sub(c.v[rest[(k + rest.length - 1) % rest.length]], c.v[rest[(k + 1) % rest.length]])); if (l < bl) { bl = l; best = k; } }
      f.push([rest[(best + rest.length - 1) % rest.length], rest[best], rest[(best + 1) % rest.length]]);
      rest.splice(best, 1);
    }
    f.push(rest);
  }
  return { cage: { ...c, f }, split };
}
export function move(cage, sel, delta) {
  const c = cloneCage(cage), list = selPoints(cage, sel);
  if (!list.length) refuse('model.err.massfree.pick');
  if (!delta.every(Number.isFinite)) refuse('model.err.massfree.value');
  for (const i of list) c.v[i] = add(c.v[i], delta);
  const r = splitBent(c);
  checkCage(r.cage);
  return r;
}
export const faceMoveDelta = (cage, faces, d) => mul(unit(picked(cage, faces).reduce((s, fi) => add(s, normalOf(cage, fi)), [0, 0, 0])), d);

export function splitFaces(cage, faces) {
  const c = cloneCage(cage), list = picked(c, faces), chosen = new Set(list);
  if (c.f.reduce((s, f) => s + f.length, 0) + list.reduce((s, i) => s + c.f[i].length * 4, 0) > 6000) refuse('model.err.massfree.dense');
  const mids = new Map(), sharp = new Set(c.crease.map(([a, b]) => ek(a, b)));
  const midOf = (a, b) => { const k = ek(a, b); if (!mids.has(k)) mids.set(k, c.v.push(mul(add(c.v[a], c.v[b]), 0.5)) - 1); return mids.get(k); };
  const centres = list.map((fi) => c.v.push(avg(cage.f[fi].map((i) => cage.v[i]))) - 1);
  list.forEach((fi) => cage.f[fi].forEach((a, i) => midOf(a, cage.f[fi][(i + 1) % cage.f[fi].length])));
  const f = [];
  cage.f.forEach((loop, fi) => {
    const n = loop.length;
    if (chosen.has(fi)) {
      const mid = centres[list.indexOf(fi)];
      loop.forEach((a, i) => f.push([a, midOf(a, loop[(i + 1) % n]), mid, midOf(loop[(i + n - 1) % n], a)]));
    } else {
      f.push(loop.flatMap((a, i) => { const m = mids.get(ek(a, loop[(i + 1) % n])); return m === undefined ? [a] : [a, m]; }));
    }
  });
  c.f = f;
  c.crease = c.crease.flatMap(([a, b]) => { const m = mids.get(ek(a, b)); return m === undefined ? [[a, b]] : [[a, m], [m, b]]; });
  void sharp;
  return checkCage(c);
}

export function toggleSharp(cage, edges) {
  const c = cloneCage(cage), E = edgeMap(c), keys = (edges || []).filter((k) => E.has(k));
  if (!keys.length) refuse('model.err.massfree.pickedge');
  const now = new Set(c.crease.map(([a, b]) => ek(a, b)));
  const on = keys.some((k) => !now.has(k));
  for (const k of keys) { if (on) now.add(k); else now.delete(k); }
  c.crease = [...now].map((k) => k.split(',').map(Number));
  return c;
}

export function setLevel(cage, level) {
  const c = cloneCage(cage), n = Math.max(0, Math.min(MAX_LEVEL, level));
  if (level > MAX_LEVEL) refuse('model.err.massfree.level', { n: MAX_LEVEL });
  if (limitFaceCount(c, n) > MAX_LIMIT_FACES) refuse('model.err.massfree.dense');
  c.level = n;
  if (n > 0 && !c.grounded) {
    // the mass keeps its footprint: the ring on the ground is sharp, and its corners stay where they are
    const [lo] = zRange(c), low = (i) => Math.abs(c.v[i][2] - lo) < 1;
    const E = edgeMap(c), now = new Set(c.crease.map(([a, b]) => ek(a, b))), at = new Map();
    for (const e of E.values()) if (low(e.a) && low(e.b) && e.faces.some((fi) => !c.f[fi].every(low))) {
      now.add(e.key);
      for (const [i, j] of [[e.a, e.b], [e.b, e.a]]) { if (!at.has(i)) at.set(i, []); at.get(i).push(unit(sub(c.v[j], c.v[i]))); }
    }
    c.crease = [...now].map((k) => k.split(',').map(Number));
    c.corner = [...new Set([...c.corner, ...[...at].filter(([, d]) => d.length !== 2 || dot(d[0], d[1]) > -0.9999).map(([i]) => i)])];
    c.grounded = true;
  }
  return c;
}

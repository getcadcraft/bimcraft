/* SPDX-License-Identifier: Apache-2.0 */
/**
 * energy-shell.js — the analytical shell of the rooms the heating and cooling loads use (0.16), as outlines: what bounds each room, on the
 * room side of the element. DOM-free: node bin/test-bimcraft.mjs --energyshell. Drawn by energy-shell-ui.js; the face cutting is also the
 * gbXML writer's (gbxml-write.js).
 *
 *   shellRoom(ctx, er) → { surfaces, areaOnly, open (m²), links (open connections into another room, m²) }
 *   shellContext(W, api, mid, prods) → ctx           er = a room of gatherEnergy (parts with areas), prods = gatherRooms(…, { keep: true }).prods
 *   surface = { room, element, cls, kind: wall | window | door | roof | floor | ground | ceiling, exposure: outside | ground | room,
 *               adj (space id | null), loops: [[[x, y, z]…]…] mm (pieces without holes: a wall's pieces never cover its openings), area (m²), n }
 *   An element that bounds the room but has no flat face to draw on is in areaOnly: { room, element, cls, kind, exposure, adj, area, n, at: [x, y, z] mm }.
 *   Coordinates are the gathered model's own (the frame of prods), millimetres, Z up.
 *
 *   How: each plane of the room's own shell (energy-ep.js planes) is one face. Windows and doors are cut out of it at their own size
 *   (OverallWidth × OverallHeight); the rest is cut along the edges of every element and room nearby and each cell is asked what lies behind
 *   it, with the loads' own ray (energy-bim.js boundAt). Cells with one answer are joined.
 */
import { planes } from './energy-ep.js';
import { booleanPieces, inOutline, area as area2 } from './plan-regions.js';
import { boundAt, boundNear, isBound, kindOf } from './energy-bim.js';
import { facing } from './daylight-bim.js';
import { val, lengthUnitMm } from './ifc-util.js';

export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
export const tri = (tr, i) => [[tr[i], tr[i + 1], tr[i + 2]], [tr[i + 3], tr[i + 4], tr[i + 5]], [tr[i + 6], tr[i + 7], tr[i + 8]]];
function signedVolume(tr) {
  let v = 0;
  for (let i = 0; i + 8 < tr.length; i += 9) { const [a, b, c] = tri(tr, i); v += dot(a, cross(b, c)) / 6; }
  return v;
}

// ------------------------------------------------------------------ a room's faces
/** The plane's own axes: u to the right seen from outside, v up in the plane (n out). */
export function axes(n) {
  const u = Math.abs(n[2]) > 0.999 ? [1, 0, 0] : unit(cross([0, 0, 1], n));
  return { u, v: cross(n, u) };
}
const BIG = 1e8;
export const EVERYTHING = [[-BIG, -BIG], [BIG, -BIG], [BIG, BIG], [-BIG, BIG]];
/** A face's pieces, in its own millimetres, counter-clockwise, without holes. */
export const to2 = (f, p) => [dot(p, f.u) * 1000, dot(p, f.v) * 1000];
export const to3 = (f, q) => [0, 1, 2].map((k) => (f.u[k] * q[0] + f.v[k] * q[1]) / 1000 + f.n[k] * f.d);
export const areaOf = (loops) => loops.reduce((s, l) => s + area2(l), 0) / 1e6;
export const ccw = (l) => (area2(l) < 0 ? l.slice().reverse() : l);
export function facesOf(tr) {
  const flip = signedVolume(tr) < 0;
  let src = tr;
  if (flip) {
    src = Float64Array.from(tr);
    for (let i = 0; i + 8 < src.length; i += 9) for (let k = 0; k < 3; k++) { const t = src[i + 3 + k]; src[i + 3 + k] = src[i + 6 + k]; src[i + 6 + k] = t; }
  }
  const out = [];
  for (const g of planes(src)) {
    const n = unit(g.n), f = { n, d: dot(n, g.tris[0][0]), ...axes(n) };
    const tl = g.tris.map((t) => ccw(t.map((p) => to2(f, p)))).filter((l) => Math.abs(area2(l)) > 1);
    if (!tl.length) continue;
    f.loops = booleanPieces(tl, EVERYTHING, 'and').filter((l) => area2(l) > 100);
    if (f.loops.length) out.push(f);
  }
  // a fixed order, so ids do not change between saves
  const key = (f) => [...f.n.map((v) => Math.round(v * 1000)), Math.round(f.d * 1000)];
  out.sort((a, b) => { const x = key(a), y = key(b); for (let i = 0; i < 4; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; });
  return out;
}
/** A point well inside a loop (mm): the centroid of its largest ear-free triangle fan, else an edge-midpoint inset. */
export function pointIn(loop) {
  const c = loop.reduce((s, p) => [s[0] + p[0] / loop.length, s[1] + p[1] / loop.length], [0, 0]);
  if (inOutline(c[0], c[1], loop)) return c;
  for (let i = 0; i < loop.length; i++) {
    const a = loop[i], b = loop[(i + 1) % loop.length], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
    const q = [(a[0] + b[0]) / 2 - dy / l * 20, (a[1] + b[1]) / 2 + dx / l * 20];
    if (inOutline(q[0], q[1], loop)) return q;
  }
  return c;
}

// ------------------------------------------------------------------ the shell of a room
const OPENING = /WINDOW|DOOR/;
/** What a surface is, from the element and the way its face looks. */
export function shellKind(cls, n, exposure) {
  if (/WINDOW/.test(cls)) return 'window';
  if (/DOOR/.test(cls)) return 'door';
  if (n && n[2] > 0.7) return exposure === 'outside' ? 'roof' : 'ceiling';
  if (n && n[2] < -0.7) return exposure === 'ground' ? 'ground' : 'floor';
  return 'wall';
}
const EXPOSURE = { adjacent: 'room', outside: 'outside', ground: 'ground' };
export function shellContext(W, api, mid, prods) {
  const spaces = [...prods].filter(([, p]) => p.cls === 'IFCSPACE');
  return { W, api, mid, prods, spaces, bound: [...prods].filter(([, p]) => isBound(p.cls)), lowestZ: Math.min(...spaces.map(([, p]) => p.box.lo[2])), mm: lengthUnitMm(api, mid) };
}
const boxCorners = (b) => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i & 1 ? b.hi[0] : b.lo[0], i & 2 ? b.hi[1] : b.lo[1], i & 4 ? b.hi[2] : b.lo[2]]);
/** Cut positions along one axis of a face: its own vertices, the edges of what is near, and no cell over STEP mm. */
function cutsOf(values, lo, hi, STEP = 1000) {
  const s = [lo, ...values.filter((v) => v > lo + 5 && v < hi - 5), hi].sort((a, b) => a - b), out = [s[0]];
  for (let i = 1; i < s.length; i++) {
    const from = out[out.length - 1], d = s[i] - from;
    if (d < 5) { if (i === s.length - 1) out[out.length - 1] = s[i]; continue; }
    const k = Math.ceil(d / STEP);
    for (let j = 1; j <= k; j++) out.push(from + (d * j) / k);
  }
  return out;
}
const bounds2 = (loops) => loops.reduce((b, l) => l.reduce((c, p) => [Math.min(c[0], p[0]), Math.min(c[1], p[1]), Math.max(c[2], p[0]), Math.max(c[3], p[1])], b), [Infinity, Infinity, -Infinity, -Infinity]);

export function shellRoom(ctx, er) {
  const { api, mid, prods, mm } = ctx, sp = prods.get(er.id);
  const out = { surfaces: [], areaOnly: [], open: er.open || 0, links: er.parts.filter((p) => p.cls === 'OPENING').reduce((s, p) => s + p.area, 0) };
  if (!sp) return out;
  const near = boundNear(ctx.bound, sp), solid = near.filter(([, p]) => !OPENING.test(p.cls)), others = ctx.spaces.filter(([id]) => id !== er.id);
  const lowest = sp.box.lo[2] <= ctx.lowestZ + 0.3;
  const faces = facesOf(sp.tr);
  const mm3 = (f, q) => to3(f, q).map((v) => v * 1000);
  const add = (f, pieces, o) => {
    const loops = pieces.filter((l) => area2(l) > 100);
    if (loops.length) out.surfaces.push({ room: er.id, ...o, kind: shellKind(o.cls, f.n, o.exposure === 'room' ? 'adjacent' : o.exposure), loops: loops.map((l) => l.map((q) => mm3(f, q))), area: areaOf(loops), n: f.n });
  };
  const rest = faces.map((f) => f.loops);
  // ---- windows and doors: their own size, in the face they stand in
  const openings = new Map();
  for (const p of er.parts) if (p.id !== null && OPENING.test(p.cls) && (!openings.has(p.id) || openings.get(p.id).area < p.area)) openings.set(p.id, p);
  for (const [id, part] of openings) {
    const q = prods.get(id), l = api.GetLine(mid, id, false);
    if (!q) continue;
    const c = [0, 1, 2].map((k) => (q.box.lo[k] + q.box.hi[k]) / 2), ext = [0, 1, 2].map((k) => q.box.hi[k] - q.box.lo[k]);
    const flat = !/DOOR/.test(q.cls) && ext[2] < Math.min(ext[0], ext[1]);
    const dir = flat ? null : facing(q.tr);
    let best = null;
    faces.forEach((f, i) => {
      if (flat ? f.n[2] < 0.7 : Math.abs(f.n[0] * dir[0] + f.n[1] * dir[1]) < 0.98) return;
      const d = Math.abs(dot(c, f.n) - f.d), p2 = to2(f, c);
      if (d > (flat ? 1.5 : 1) || (best && d >= best.d) || !f.loops.some((x) => inOutline(p2[0], p2[1], x))) return;
      best = { i, d };
    });
    if (!best) continue;
    const f = faces[best.i];
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (let i = 0; i < q.tr.length; i += 3) { const [x, y] = to2(f, [q.tr[i], q.tr[i + 1], q.tr[i + 2]]); u0 = Math.min(u0, x); u1 = Math.max(u1, x); v0 = Math.min(v0, y); v1 = Math.max(v1, y); }
    const ow = Number(val(l?.OverallWidth)) * mm, oh = Number(val(l?.OverallHeight)) * mm;
    if (!flat && ow > 0 && oh > 0) { const um = (u0 + u1) / 2; u0 = um - ow / 2; u1 = um + ow / 2; v1 = v0 + oh; }
    const rect = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
    const pieces = booleanPieces(rest[best.i], rect, 'and');
    add(f, pieces, { element: id, cls: q.cls, exposure: EXPOSURE[part.exposure], adj: part.adj });
    rest[best.i] = booleanPieces(rest[best.i], rect, 'sub').filter((x) => area2(x) > 100);
  }
  // ---- the rest of each face: cell by cell, what lies behind
  faces.forEach((f, fi) => {
    if (!rest[fi].length) return;
    const b = bounds2(rest[fi]), us = [], vs = [];
    for (const loop of rest[fi]) for (const [u, v] of loop) { us.push(u); vs.push(v); }
    for (const [id, q] of [...solid, ...others]) {
      if (id === er.id) continue;
      for (const corner of boxCorners(q.box)) { const [u, v] = to2(f, corner); us.push(u); vs.push(v); }
    }
    const cu = cutsOf(us, b[0], b[2]), cv = cutsOf(vs, b[1], b[3]), groups = new Map();
    for (let i = 0; i + 1 < cu.length; i++) for (let j = 0; j + 1 < cv.length; j++) {
      const cell = [[cu[i], cv[j]], [cu[i + 1], cv[j]], [cu[i + 1], cv[j + 1]], [cu[i], cv[j + 1]]];
      for (const piece of booleanPieces(rest[fi], cell, 'and')) {
        if (area2(piece) < 100) continue;
        const p = to3(f, pointIn(piece)).map((v, k) => v + f.n[k] * 1e-4);
        let hit = boundAt(p, f.n, near, others, lowest);
        if (hit.id !== null && OPENING.test(hit.cls)) hit = boundAt(p, f.n, solid, others, lowest);   // the frame round an opening
        if (hit.id === null) continue;   // an open side or a connection into another room: nothing bounds it
        const key = hit.id + '|' + hit.exposure + '|' + (hit.adj ?? '');
        if (!groups.has(key)) groups.set(key, { hit, pieces: [] });
        groups.get(key).pieces.push(piece);
      }
    }
    for (const { hit, pieces } of groups.values()) add(f, booleanPieces(pieces, EVERYTHING, 'and'), { element: hit.id, cls: hit.cls, exposure: EXPOSURE[hit.exposure], adj: hit.adj });
  });
  // ---- an element that bounds the room but got no outline: its area is kept, drawn as a mark at its middle
  const drawn = new Set(out.surfaces.map((s) => s.element));
  for (const p of er.parts) {
    if (p.id === null || drawn.has(p.id) || p.area < 0.05) continue;
    const q = prods.get(p.id);
    if (!q) continue;
    out.areaOnly.push({ room: er.id, element: p.id, cls: p.cls, kind: kindOf(p.cls), exposure: EXPOSURE[p.exposure], adj: p.adj, area: p.area, n: p.n, at: [0, 1, 2].map((k) => (q.box.lo[k] + q.box.hi[k]) * 500) });
  }
  return out;
}

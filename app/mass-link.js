/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mass-link.js: walls, floors and a roof slab made on the faces of a building mass, which remember the face and follow it
 * (0.15 MW.694). No DOM: tools/bimcraft-test/mass-faces-ifc-test.mjs runs it in Node on a real IFC model.
 *
 * A side face gets ONE wall over the mass's whole height (its outer face on the mass face); each level that cuts the mass gets
 * a drawn floor with the mass's outline (top at the level); the top face gets a drawn floor with use "roof" (its underside on the
 * mass's top). Masses are upright prisms, so every face is flat. Blocks pulled out of part of a face are not offered.
 *
 * Each element carries pset CadCraft_MassFace: Mass (the mass's GlobalId), MassId, Face side | floor | roof, Index + Count (sides),
 * Edge (the mass edge when it was last made or updated, world mm), Level (floors: the level's GlobalId), Made (what was written,
 * JSON, world mm: how an edit by hand is told from a mass that changed).
 *
 *   massShape(w, mass) -> { pts (anticlockwise, world mm), z0, z1 }
 *   sideFaces(pts) -> [{ i, a, b, len, n (outward), compass 'n' | 'ne' | … }]
 *   readLinks(w) -> [{ guid, id, kind 'wall' | 'slab', face, index, count, edge, level, made, mass, massId }]
 *   makeOnFaces(massGuid, { sides [i], floors, roof, wallType, floorType, roofType }) -> op   what the face already has is left
 *   planFollow(w, massGuid) -> [{ guid, face, index, level, status: 'same' | 'update' | 'edited' | 'gone' | 'blocked' }]
 *   followMass(massGuid, { overwrite }) -> op     moves what is 'update' (and 'edited' when overwrite) to the mass; never deletes
 *   followIn(w, massGuid, { overwrite })          the same inside a writer in hand (mass-options.js reshapeOption, automatic)
 *   orphanLinks(w) -> links whose mass is not in the model any more
 */
import { op, settleFor, afterWallMoveFor } from './model-ops.js';
import { readLevels, addLevel } from './model-levels.js';
import { addWall, updateWall, readWalls, wallType, typeThickness } from './model-walls.js';
import { readOpenings } from './model-openings.js';
import { writeDrawnFloor, readDrawnFloors, changeDrawnFloorIn, inside } from './model-floors.js';
import { elementType, typeTotal } from './element-types.js';
import { readMasses, MASS_PSET } from './model-site-mass.js';
import { pinGuardProps } from './pin-core.js';
import { inv4, apply4, val } from './ifc-util.js';
import { scaleT, round } from './model-write.js';
import { ringArea as area } from './geom2d.js';
import { limitOfCage, sliceAt, zRange, faceNormalOf, isFlat, joinFaces } from './mass-cage.js';   // MW.1366: freeform masses

export const LINK_PSET = 'CadCraft_MassFace';
const SLAB_T = 6 * 25.4;   // a concrete floor with no type (model-slabs.js FLOOR_KINDS)
const TOL = 1;             // mm
const refuse = (key) => { throw Object.assign(new Error(key), { key }); };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const r3 = (p) => [round(p[0], 3), round(p[1], 3)];

export function massShape(w, m) {
  const zb = scaleT(w.api.GetWorldTransformMatrix(w.mid, w.api.GetLine(w.mid, m.id, false).ObjectPlacement.value), w.unitMm)[14];
  const ps = w.readPset(m.id, MASS_PSET) || {};
  if (m.cage) return freeShape(m.cage, zb);   // MW.1366
  const body = m.solid ? m.solid[0] : { pts: m.pts, z0: 0, h: Number(ps.Height) > 0 ? Number(ps.Height) * w.unitMm : m.floors * m.floorHeight };
  const pts = body.pts.map((q) => q.slice());
  if (area(pts) < 0) pts.reverse();
  return { pts, z0: zb + body.z0, z1: zb + body.z0 + body.h };
}
const compassOf = (n) => ['e', 'ne', 'n', 'nw', 'w', 'sw', 's', 'se'][(Math.round(Math.atan2(n[1], n[0]) / (Math.PI / 4)) + 8) % 8];
/**
 * MW.1366: a freeform mass for this file. sides = its upright flat rectangles (a wall fits each), roofs = its flat tops,
 * leaning = how many faces of the cage lean or curve (or are upright but no rectangle), so that no wall is made there.
 */
function freeShape(cage, zb) {
  const mesh = limitOfCage(cage), [lo, hi] = zRange(mesh);
  const per = cage.level ? cage.f.map((f) => f.length * 4 ** (cage.level - 1)) : cage.f.map(() => 1);
  const from = per.flatMap((n, i) => Array(n).fill(i));
  let rects = [];
  const tops = [], leaning = new Set();
  mesh.f.forEach((loop, fi) => {
    const P = loop.map((i) => mesh.v[i]), n = faceNormalOf(mesh, fi);
    if (isFlat(P, 1) && n[2] > 0.9998) { tops.push(loop); return; }
    const z0 = Math.min(...P.map((p) => p[2])), z1 = Math.max(...P.map((p) => p[2]));
    if (n[2] < -0.9998 && z1 - lo < TOL) return;   // the underside on the ground
    if (isFlat(P, 1) && Math.abs(n[2]) < 0.01746) {   // within one degree of upright
      const h = Math.hypot(n[0], n[1]), nx = n[0] / h, ny = n[1] / h, u = [-ny, nx];
      const us = P.map((p) => p[0] * u[0] + p[1] * u[1]), u0 = Math.min(...us), u1 = Math.max(...us), off = P.reduce((s, p) => s + p[0] * nx + p[1] * ny, 0) / P.length;
      const a2 = Math.abs(P.reduce((s, p, k) => { const q = P[(k + 1) % P.length]; return s + us[k] * q[2] - us[(k + 1) % P.length] * p[2]; }, 0)) / 2;
      if (a2 > 1e4 && Math.abs(a2 - (u1 - u0) * (z1 - z0)) < 0.002 * a2) { rects.push({ n: [nx, ny], u, u0, u1, z0, z1, off }); return; }
    }
    leaning.add(from[fi]);
  });
  const same = (a, b) => a.n[0] * b.n[0] + a.n[1] * b.n[1] > 0.99999 && Math.abs(a.off - b.off) < TOL;
  for (let changed = rects.length < 4000; changed;) {   // pieces of one upright rectangle make one wall
    changed = false;
    for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
      const a = rects[i], b = rects[j];
      if (!same(a, b)) continue;
      const beside = Math.abs(a.z0 - b.z0) < TOL && Math.abs(a.z1 - b.z1) < TOL && (Math.abs(a.u1 - b.u0) < TOL || Math.abs(b.u1 - a.u0) < TOL);
      const over = Math.abs(a.u0 - b.u0) < TOL && Math.abs(a.u1 - b.u1) < TOL && (Math.abs(a.z1 - b.z0) < TOL || Math.abs(b.z1 - a.z0) < TOL);
      if (!beside && !over) continue;
      rects[i] = { ...a, u0: Math.min(a.u0, b.u0), u1: Math.max(a.u1, b.u1), z0: Math.min(a.z0, b.z0), z1: Math.max(a.z1, b.z1) };
      rects.splice(j, 1); j = i; changed = true;
    }
  }
  const sides = rects.map((r, i) => {
    const at = (s) => [r.u[0] * s + r.n[0] * r.off, r.u[1] * s + r.n[1] * r.off];
    return { i, a: at(r.u0), b: at(r.u1), len: r.u1 - r.u0, n: r.n, compass: compassOf(r.n), z0: zb + r.z0, z1: zb + r.z1 };
  });
  const flat = tops.length < 2000 ? joinFaces({ v: mesh.v, f: tops }) : { v: mesh.v, f: tops };
  const roofs = flat.f.map((loop) => ({ pts: loop.map((i) => [flat.v[i][0], flat.v[i][1]]), z: zb + flat.v[loop[0]][2] }));
  const loopsAt = (z) => sliceAt(mesh, z - zb + 1).loops.filter((l) => area(l) > 0);
  const pts = loopsAt(zb + lo)[0] || [];
  return { free: true, pts, z0: zb + lo, z1: zb + hi, sides, roofs, leaning: leaning.size, loopsAt };
}
/** The wall centre line of an upright face of a freeform mass: moved in by half the wall, mitred with the faces that meet it. */
function freeLine(sides, f, t) {
  const line = (g) => ({ a: [g.a[0] - g.n[0] * t / 2, g.a[1] - g.n[1] * t / 2], b: [g.b[0] - g.n[0] * t / 2, g.b[1] - g.n[1] * t / 2], d: [g.b[0] - g.a[0], g.b[1] - g.a[1]] });
  const me = line(f), over = (g) => g !== f && Math.min(f.z1, g.z1) - Math.max(f.z0, g.z0) > TOL;
  const meet = (g, fallback) => {
    if (!g) return fallback;
    const q = line(g), k = me.d[0] * q.d[1] - me.d[1] * q.d[0];
    if (Math.abs(k) < 1e-6 * f.len * g.len) return fallback;
    const s = ((q.a[0] - me.a[0]) * q.d[1] - (q.a[1] - me.a[1]) * q.d[0]) / k;
    return [me.a[0] + s * me.d[0], me.a[1] + s * me.d[1]];
  };
  return { a: meet(sides.find((g) => over(g) && dist(g.b, f.a) < TOL), me.a), b: meet(sides.find((g) => over(g) && dist(g.a, f.b) < TOL), me.b) };
}
const middleOf = (P) => [P.reduce((s, p) => s + p[0], 0) / P.length, P.reduce((s, p) => s + p[1], 0) / P.length];
const nearest = (list, score) => list.map((x) => [score(x), x]).sort((a, b) => a[0] - b[0])[0]?.[1] || null;
/** Which upright face of a freeform mass a wall was made on, or null. */
function freeMatch(l, sides) {
  const [a, b] = l.edge, E = rightOf(a, b), mid = middleOf(l.edge);
  return nearest(sides.filter((f) => f.n[0] * E[0] + f.n[1] * E[1] > 0.99996), (f) => dist(mid, middleOf([f.a, f.b])) + Math.abs(f.z0 - l.made.z) + Math.abs(f.z1 - f.z0 - l.made.h) / 2);
}
const rightOf = (a, b) => { const L = dist(a, b) || 1; return [(b[1] - a[1]) / L, -(b[0] - a[0]) / L]; };
export function sideFaces(pts) {
  return pts.map((a, i) => {
    const b = pts[(i + 1) % pts.length], n = rightOf(a, b);
    const k = (Math.round(Math.atan2(n[1], n[0]) / (Math.PI / 4)) + 8) % 8;
    return { i, a, b, len: dist(a, b), n, compass: ['e', 'ne', 'n', 'nw', 'w', 'sw', 's', 'se'][k] };
  });
}
/** The wall's centre line on side i: the outline moved inward by half the thickness, so the wall's outer face is the mass face. */
function centreLine(pts, i, t) {
  const n = pts.length, line = (k) => {
    const a = pts[(k + n) % n], b = pts[(k + 1 + n) % n], o = rightOf(a, b);
    return { a: [a[0] - o[0] * t / 2, a[1] - o[1] * t / 2], b: [b[0] - o[0] * t / 2, b[1] - o[1] * t / 2], d: [b[0] - a[0], b[1] - a[1]] };
  };
  const meet = (p, q, fallback) => {
    const k = p.d[0] * q.d[1] - p.d[1] * q.d[0];
    if (Math.abs(k) < 1e-6 * dist([0, 0], p.d) * dist([0, 0], q.d)) return fallback;
    const s = ((q.a[0] - p.a[0]) * q.d[1] - (q.a[1] - p.a[1]) * q.d[0]) / k;
    return [p.a[0] + s * p.d[0], p.a[1] + s * p.d[1]];
  };
  const me = line(i);
  return { a: meet(me, line(i - 1), me.a), b: meet(me, line(i + 1), me.b) };
}
const cutLevels = (levels, s) => levels.filter((l) => l.elevation >= s.z0 - TOL && l.elevation < s.z1 - TOL);
const levelAt = (levels, z) => [...levels].reverse().find((l) => l.elevation <= z + TOL) || levels[0];
const toStorey = (w, storey, p) => { const q = apply4(inv4(w.storeyWorld(storey)), p[0], p[1], 0); return [q[0], q[1]]; };
const toWorld = (w, storey, p) => { const q = apply4(w.storeyWorld(storey), p[0], p[1], 0); return [q[0], q[1]]; };
const slabThickness = (w, key) => (key ? typeTotal(elementType('floor', key, w)) : SLAB_T);
const findMass = (masses, l) => masses.find((m) => m.guid === l.mass) || (l.massId ? masses.find((m) => m.massId === l.massId) : null);

function parse(s, fallback) { try { return JSON.parse(String(s)); } catch (e) { return fallback; } }
function linkOf(w, id) {
  const p = w.readPset(id, LINK_PSET);
  if (!p) return null;
  const made = parse(p.Made, null), edge = parse(p.Edge, null);
  return { face: String(p.Face || ''), index: Number(p.Index) || 0, count: Number(p.Count) || 0, edge, level: String(p.Level || ''), made, mass: String(p.Mass || ''), massId: String(p.MassId || '') };
}
export function readLinks(w) {
  const out = [];
  for (const x of readWalls(w)) { const l = linkOf(w, x.id); if (l?.face === 'side' && l.made && l.edge) out.push({ ...l, kind: 'wall', guid: x.guid, id: x.id, el: x }); }
  for (const x of readDrawnFloors(w)) { const l = linkOf(w, x.id); if ((l?.face === 'floor' || l?.face === 'roof') && l.made) out.push({ ...l, kind: 'slab', guid: x.guid, id: x.id, el: x }); }
  return out;
}
export function orphanLinks(w) {
  const masses = readMasses(w);
  return readLinks(w).filter((l) => !findMass(masses, l));
}

/** What the element is now, world mm (the same words Made uses). */
function current(w, l) {
  const x = l.el, up = w.storeyWorld(x.storey)[14];
  if (l.kind === 'wall') return { a: toWorld(w, x.storey, x.a), b: toWorld(w, x.storey, x.b), t: x.t, z: up + x.baseOffset, h: x.height, ext: x.extSide };
  const top = up + x.offset;
  return { pts: x.points.map((p) => toWorld(w, x.storey, p)), t: x.thickness, z: l.face === 'roof' ? top - x.thickness : top };
}
function writeLink(w, id, link, made) {
  w.upsertPset(id, LINK_PSET, [['Mass', 'IFCIDENTIFIER', link.mass], ['MassId', 'IFCLABEL', link.massId], ['Face', 'IFCLABEL', link.face], ['Index', 'IFCINTEGER', link.index], ['Count', 'IFCINTEGER', link.count],
    ['Edge', 'IFCTEXT', link.edge ? JSON.stringify(link.edge.map(r3)) : ''], ['Level', 'IFCIDENTIFIER', link.level], ['Made', 'IFCTEXT', JSON.stringify(made)]]);
}
/** Read the written elements back (joins and rounding included) and note what was made. notes: Map guid -> link */
function noteMade(w, notes) {
  const all = [...readWalls(w).map((x) => ['wall', x]), ...readDrawnFloors(w).map((x) => ['slab', x])];
  for (const [kind, x] of all) {
    const link = notes.get(x.guid);
    if (!link) continue;
    const c = current(w, { kind, el: x, face: link.face });
    writeLink(w, x.id, link, kind === 'wall' ? { a: r3(c.a), b: r3(c.b), t: round(c.t, 3), z: round(c.z, 3), h: round(c.h, 3) } : { pts: c.pts.map(r3), t: round(c.t, 3), z: round(c.z, 3) });
  }
}

/** Levels up to the mass's floors, where the model has none above its highest one. -> how many were added. */
function addMissingLevels(w, m, s) {
  let levels = readLevels(w), added = 0;
  const n = Math.max(1, m.floors), fh = m.floorHeight > 0 ? m.floorHeight : (s.z1 - s.z0) / n;
  for (let k = 0; k < n; k++) {
    const z = s.z0 + k * fh;
    if (z >= s.z1 - TOL || z <= levels[levels.length - 1].elevation + TOL) continue;
    addLevel(w, { name: 'Level ' + (levels.length + 1), elevation: z, height: fh, guid: val(w.guid()) });   // i18n-ignore: IFC file data, as program-mass.js names levels
    levels = readLevels(w);
    added++;
  }
  return added;
}

export function makeOnFaces(massGuid, { sides = [], floors = false, roof = false, wallType: wt = 'ext-2x6', floorType = '', roofType = '' } = {}) {
  const info = { walls: 0, floors: 0, roofs: 0, levels: 0, had: 0, leaning: 0 };
  const run = op((w) => makeIn(w, massGuid, { sides, floors, roof, wallType: wt, floorType, roofType, info }));
  run.info = info;
  return run;
}
/** MW.1366: a freeform mass developed: walls on its upright faces, floors at every level, roofs on its flat tops, the mass goes. */
export function developFreeIn(w, m, { wallType: wt = 'ext-2x6', info = {} } = {}) {
  const r = makeIn(w, m.guid, { sides: 'all', floors: true, roof: true, wallType: wt, info, link: false });
  w.dropProduct([m.id]);
  return r;
}
function makeIn(w, massGuid, { sides = [], floors = false, roof = false, wallType: wt = 'ext-2x6', floorType = '', roofType = '', info = {}, link = true }) {
    Object.assign(info, { walls: 0, floors: 0, roofs: 0, levels: 0, had: 0, leaning: 0 });
    const m = readMasses(w).find((x) => x.guid === massGuid);
    if (!m) refuse('model.err.mass.none');
    if (!readLevels(w).length) refuse('model.err.nolevel');
    if (sides !== 'all' && !sides.length && !floors && !roof) refuse('model.err.masslink.pick');
    const s = massShape(w, m), faces = s.free ? s.sides : sideFaces(s.pts);
    const pick = sides === 'all' ? faces.map((f) => f.i) : [...sides];
    if (s.free) info.leaning = s.leaning;
    const have = readLinks(w).filter((l) => findMass([m], l));
    if (floors) info.levels = addMissingLevels(w, m, s);
    const levels = readLevels(w), notes = new Map(), ids = [], storeys = new Set(), made = new Map();
    const base = { mass: m.guid, massId: m.massId, index: 0, count: s.free ? faces.length : s.pts.length, edge: null, level: '' };
    const t = typeThickness(wallType(wt, w));
    const low = levelAt(levels, s.z0);
    for (const i of pick) {
      const f = faces[i];
      if (!f) refuse('model.err.massface.face');
      if (have.some((l) => l.face === 'side' && (s.free ? freeMatch(l, faces) === f : sideMatch(l, s.pts) === i))) { info.had++; continue; }
      const c = s.free ? freeLine(faces, f, t) : centreLine(s.pts, i, t);
      const zs = s.free ? [f.z0, f.z1] : [s.z0, s.z1], on = s.free ? levelAt(levels, f.z0) : low;
      const r = addWall(w, { storey: on.id, a: toStorey(w, on.id, c.a), b: toStorey(w, on.id, c.b), typeKey: wt, baseOffset: zs[0] - on.elevation, height: zs[1] - zs[0], extSide: 'right', justification: 'exterior' });
      notes.set(r.guid, { ...base, face: 'side', index: i, edge: [f.a, f.b] });
      made.set(r.guid, r.id); ids.push(r.id); storeys.add(on.id); info.walls++;
    }
    if (storeys.size) settleFor(w, [...storeys]);
    const slab = (l, use, typeKey, offset, link, ring = s.pts) => {
      const r = writeDrawnFloor(w, { storey: l.guid, points: ring.map((p) => toStorey(w, l.id, p)), kind: 'concrete', use, offset, typeKey, guid: val(w.guid()) });
      const [guid, id] = [...r.made][0];
      notes.set(guid, { ...base, ...link }); made.set(guid, id); ids.push(id);
    };
    if (floors) for (const l of cutLevels(levels, s)) {
      if (have.some((x) => x.face === 'floor' && x.level === l.guid)) { info.had++; continue; }
      for (const ring of s.free ? s.loopsAt(l.elevation) : [s.pts]) { slab(l, 'floor', floorType, 0, { face: 'floor', level: l.guid }, ring); info.floors++; }
    }
    if (roof && s.free) {
      if (have.some((x) => x.face === 'roof')) info.had++;
      else for (const top of s.roofs) { const l = levelAt(levels, top.z); slab(l, 'roof', roofType, top.z - l.elevation + slabThickness(w, roofType), { face: 'roof' }, top.pts); info.roofs++; }
    } else if (roof) {
      if (have.some((x) => x.face === 'roof')) info.had++;
      else { const l = levelAt(levels, s.z1); slab(l, 'roof', roofType, s.z1 - l.elevation + slabThickness(w, roofType), { face: 'roof' }); info.roofs++; }
    }
    if (!notes.size) refuse('model.err.masslink.had');
    if (link) noteMade(w, notes);
    return { id: ids[0], ids, made };
}

/** Which side of the outline is the face a wall was made on: an index, or null when it is gone (or is now several pieces). */
function sideMatch(l, pts) {
  const faces = sideFaces(pts), [a, b] = l.edge, E = rightOf(a, b), L = dist(a, b), u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
  const same = faces.filter((f) => f.n[0] * E[0] + f.n[1] * E[1] > 0.99996);   // within half a degree
  if (pts.length === l.count) return same.some((f) => f.i === l.index) ? l.index : null;
  const along = (p) => (p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1];
  const over = same.filter((f) => Math.min(along(f.b), L) - Math.max(along(f.a), 0) > TOL);
  const on = over.filter((f) => Math.abs((f.a[0] - a[0]) * E[0] + (f.a[1] - a[1]) * E[1]) < TOL);
  if (on.length) return on.length === 1 ? on[0].i : null;
  return over.length === 1 ? over[0].i : null;
}

const sameRing = (p, q) => p.length === q.length && p.every((a) => q.some((b) => dist(a, b) < TOL)) && q.every((b) => p.some((a) => dist(a, b) < TOL));
const near = (a, b) => Math.abs(a - b) < TOL;
/** A wall's outer face line (world). */
const outer = (v) => { const n = rightOf(v.a, v.b); return [[v.a[0] + n[0] * v.t / 2, v.a[1] + n[1] * v.t / 2], [v.b[0] + n[0] * v.t / 2, v.b[1] + n[1] * v.t / 2]]; };
function wallEdited(c, made) {
  if (c.ext !== 'right' || !near(c.z, made.z) || !near(c.h, made.h)) return true;
  if (near(c.t, made.t)) return dist(c.a, made.a) >= TOL || dist(c.b, made.b) >= TOL;
  const now = outer(c), was = outer(made), n = rightOf(was[0], was[1]);   // another type: the outer face is what has to have stayed
  return now.some((p) => Math.abs((p[0] - was[0][0]) * n[0] + (p[1] - was[0][1]) * n[1]) >= TOL);
}

/** One link against its mass: its status and, when it has to move, where to. */
function judge(w, l, m, s, levels) {
  const c = current(w, l);
  if (s.free) return judgeFree(w, l, c, s, levels);
  if (l.face === 'side') {
    const i = sideMatch(l, s.pts);
    if (i === null) return { status: 'gone' };
    const line = centreLine(s.pts, i, c.t), edge = [s.pts[i], s.pts[(i + 1) % s.pts.length]];
    const to = { a: line.a, b: line.b, z: s.z0, h: s.z1 - s.z0, index: i, edge, count: s.pts.length };
    if (dist(c.a, to.a) < TOL && dist(c.b, to.b) < TOL && near(c.z, to.z) && near(c.h, to.h)) return { status: 'same', to };
    // the mass face itself stayed: what differs is the person's own change, which is not an update
    const moved = dist(edge[0], l.edge[0]) >= TOL || dist(edge[1], l.edge[1]) >= TOL || !near(to.z, l.made.z) || !near(to.h, l.made.h);
    if (!moved) return { status: 'same' };
    return { status: wallEdited(c, l.made) ? 'edited' : 'update', to };
  }
  let z;
  if (l.face === 'floor') {
    const level = cutLevels(levels, s).find((x) => x.guid === l.level);
    if (!level) return { status: 'gone' };
    z = level.elevation;
  } else z = s.z1;
  const to = { pts: s.pts, z, count: s.pts.length };
  const retyped = !near(c.t, l.made.t), madeZ = l.face === 'roof' && retyped ? l.made.z + l.made.t - c.t : l.made.z;
  if (sameRing(c.pts, to.pts) && near(c.z, to.z)) return { status: 'same', to };
  if (sameRing(l.made.pts, to.pts) && near(l.made.z, to.z)) return { status: 'same' };
  return { status: !sameRing(c.pts, l.made.pts) || !near(c.z, madeZ) ? 'edited' : 'update', to };
}

/** MW.1366: the same for a freeform mass. */
function judgeFree(w, l, c, s, levels) {
  if (l.face === 'side') {
    const f = freeMatch(l, s.sides);
    if (!f) return { status: 'gone' };
    const line = freeLine(s.sides, f, c.t), edge = [f.a, f.b], to = { a: line.a, b: line.b, z: f.z0, h: f.z1 - f.z0, index: f.i, edge, count: s.sides.length };
    if (dist(c.a, to.a) < TOL && dist(c.b, to.b) < TOL && near(c.z, to.z) && near(c.h, to.h)) return { status: 'same', to };
    const moved = dist(edge[0], l.edge[0]) >= TOL || dist(edge[1], l.edge[1]) >= TOL || !near(to.z, l.made.z) || !near(to.h, l.made.h);
    return moved ? { status: wallEdited(c, l.made) ? 'edited' : 'update', to } : { status: 'same' };
  }
  const was = middleOf(l.made.pts);
  let ring, z;
  if (l.face === 'floor') {
    const level = cutLevels(levels, s).find((x) => x.guid === l.level);
    ring = level && nearest(s.loopsAt(level.elevation), (p) => dist(middleOf(p), was));
    z = level?.elevation;
  } else {
    const top = nearest(s.roofs, (r) => dist(middleOf(r.pts), was) + Math.abs(r.z - l.made.z));
    ring = top?.pts; z = top?.z;
  }
  if (!ring) return { status: 'gone' };
  const to = { pts: ring, z, count: s.sides.length };
  if (sameRing(c.pts, to.pts) && near(c.z, to.z)) return { status: 'same', to };
  if (sameRing(l.made.pts, to.pts) && near(l.made.z, to.z)) return { status: 'same' };
  return { status: !sameRing(c.pts, l.made.pts) || !near(c.z, l.made.z) ? 'edited' : 'update', to };
}

function planIn(w, massGuid) {
  const m = readMasses(w).find((x) => x.guid === massGuid);
  if (!m) return [];
  const s = massShape(w, m), levels = readLevels(w);
  const rows = readLinks(w).filter((l) => findMass([m], l)).map((l) => ({ ...l, ...judge(w, l, m, s, levels), massObj: m }));
  const openings = new Map(rows.filter((r) => r.kind === 'slab').map((r) => [r.guid, r.el.openings]));
  for (const r of rows) if (r.kind === 'slab' && (r.status === 'update' || r.status === 'edited')) {
    const local = r.to.pts.map((p) => toStorey(w, r.el.storey, p));
    if (!openings.get(r.guid).every((h) => inside(local, h.points))) r.status = 'blocked';   // an opening would fall off the floor
  }
  return rows;
}
export const planFollow = (w, massGuid) => planIn(w, massGuid).map(({ guid, face, index, level, status, kind }) => ({ guid, face, index, level, status, kind }));

export function followIn(w, massGuid, { overwrite = false } = {}) {
  const rows = planIn(w, massGuid);
  const todo = rows.filter((r) => r.status === 'update' || (overwrite && r.status === 'edited'));
  const notes = new Map(), ids = [], info = { moved: 0, blocked: rows.filter((r) => r.status === 'blocked').length };
  const before = readWalls(w), ops0 = readOpenings(w, null, before), guids = [], storeys = new Set();
  for (const r of todo) {
    const x = r.el, up = w.storeyWorld(x.storey)[14];
    const link = { mass: r.massObj.guid, massId: r.massObj.massId, face: r.face, index: r.to.index ?? 0, count: r.to.count, edge: r.to.edge || null, level: r.level };
    try {
      if (r.kind === 'wall') {
        const ch = { a: toStorey(w, x.storey, r.to.a), b: toStorey(w, x.storey, r.to.b) };
        if (!near(x.baseOffset, r.to.z - up)) ch.baseOffset = r.to.z - up;
        if (!near(x.height, r.to.h) || x.topLevel) ch.height = r.to.h;
        updateWall(w, r.guid, ch, { carryJoined: false });   // a pinned wall is refused before anything is written
        guids.push(r.guid); storeys.add(x.storey);
      } else {
        const top = r.face === 'roof' ? r.to.z + x.thickness : r.to.z;
        if (!near(x.offset, top - up)) pinGuardProps(w, x.id, ['heightOffset']);
        changeDrawnFloorIn(w, r.guid, { points: r.to.pts.map((p) => toStorey(w, x.storey, p)), offset: top - up });
      }
    } catch (e) { if (e.key !== 'model.pin.err.prop') throw e; info.blocked++; continue; }
    notes.set(r.guid, link); ids.push(x.id); info.moved++;
  }
  if (guids.length) { afterWallMoveFor(w, before, ops0, guids); settleFor(w, [...storeys], guids); }
  noteMade(w, notes);
  return { ids, info };
}
export function followMass(massGuid, { overwrite = false } = {}) {
  const info = { moved: 0, blocked: 0 };
  const run = op((w) => {
    const r = followIn(w, massGuid, { overwrite });
    Object.assign(info, r.info);
    if (!r.info.moved) refuse('model.err.masslink.nothing');
    return { id: r.ids[0] ?? null, ids: r.ids, made: new Map() };
  });
  run.info = info;
  return run;
}

/** The mass's own "update automatically" tick (pset CadCraft_SiteMass FollowFaces). */
export const follows = (w, id) => /^(\.?T\.?|true)$/i.test(String(w.readPset(id, MASS_PSET)?.FollowFaces ?? ''));
export function setFollow(massGuid, on) {
  return op((w) => {
    const m = readMasses(w).find((x) => x.guid === massGuid);
    if (!m) refuse('model.err.mass.none');
    w.upsertPset(m.id, MASS_PSET, [['FollowFaces', 'IFCBOOLEAN', !!on]]);
    return { id: m.id, ids: [m.id], made: new Map() };
  });
}

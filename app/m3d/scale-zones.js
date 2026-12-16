/* SPDX-License-Identifier: Apache-2.0 */
/**
 * scale-zones.js — protected zones: regions that keep their size while the rest of an object is scaled. DOM-free.
 *
 * A zone is a group placement with `zone: true`; its region is the box of that placement along the axes of the group
 * that is open. When a selection is scaled:
 *   - a point inside a zone that reaches what is scaled moves as one block with the zone: by where the zone's centre goes;
 *   - every other point is scaled as before;
 *   - edges that cross a zone's box are first cut there, so the part inside stays rigid and straight;
 *   - faces that would stop being flat are split into triangles;
 *   - the zone itself moves with its centre and keeps its size.
 * Zones that reach nothing change nothing. Zones that overlap or touch, a scale that would push the object into a zone,
 * and a zone reaching a mesh or a worked-out copy are refused in words (the caller's model.change / preview then keeps
 * the model as it was).
 *
 *   scaleSel(model, def, sel, m4)   m4 = the scale in def's coordinates; without a reaching zone it is transformSel
 *   zoneScope(model, def, sel)      the definitions scaleSel may change (for Model.preview's scope)
 *   setZone(def, iids, on)          switch Protected zone on or off for placements
 */
import { EPS, add, sub, apply, mmul, translation, invert, ident, dot, len, norm, frame, to2 } from './vec.js';
import { transformSel, selVerts, splitEdge, vAdd, fAdd, faceTris, facePlane, cleanup, isStacked } from './model.js';
import { t } from './i18n.js';

const TOL = EPS * 10;
const fail = (key, vars) => { const e = new Error(t(key, vars)); e.zone = true; throw e; };

export function setZone(def, iids, on) {
  let n = 0;
  for (const id of iids) {
    const i = def.insts.get(id);
    if (!i) continue;
    if (on) i.zone = true; else delete i.zone;
    n++;
  }
  return n;
}

export function zoneScope(model, def, sel) {
  const ids = new Set([def.id]);
  // without a zone anywhere only def changes: a live preview then rebuilds nothing below it
  if (![...model.defs.values()].some((d) => [...d.insts.values()].some((i) => i.zone))) return [...ids];
  const down = (d, depth) => {
    for (const i of d.insts.values()) {
      const c = model.def(i.def);
      if (c && !ids.has(c.id) && depth < 32) { ids.add(c.id); down(c, depth + 1); }
    }
  };
  for (const s of sel) {
    if (s.t !== 'i') continue;
    const i = def.insts.get(s.id), c = i && model.def(i.def);
    if (c) { ids.add(c.id); down(c, 1); }
  }
  return [...ids];
}

/** Every zone placement that can matter: siblings in `def` and zones inside the selected objects, with boxes in def's axes. */
function findZones(model, def, sel) {
  const out = [];
  const take = (parent, iid, inst, world) => {
    const d = model.def(inst.def), box = d && model.bbox(d, world);
    if (box) out.push({ parent, iid, box, c: [0, 1, 2].map((k) => (box.min[k] + box.max[k]) / 2), name: inst.name || d.name });
  };
  for (const [iid, inst] of def.insts) if (inst.zone) take(def, iid, inst, inst.m);
  const down = (d, W, depth) => {
    if (depth > 32) return;
    for (const [iid, inst] of d.insts) {
      const M = mmul(W, inst.m), c = model.def(inst.def);
      if (inst.zone) take(d, iid, inst, M); else if (c) down(c, M, depth + 1);
    }
  };
  for (const s of sel) {
    if (s.t !== 'i') continue;
    const inst = def.insts.get(s.id), d = inst && !inst.zone && model.def(inst.def);
    if (d) down(d, inst.m, 1);
  }
  return out;
}

const inside = (z, p) => p[0] >= z.box.min[0] - TOL && p[0] <= z.box.max[0] + TOL && p[1] >= z.box.min[1] - TOL && p[1] <= z.box.max[1] + TOL && p[2] >= z.box.min[2] - TOL && p[2] <= z.box.max[2] + TOL;

/** Inside the block a zone holds once it has moved. */
const strictly = (z, q) => z.moved.min.every((lo, k) => q[k] > lo + TOL && q[k] < z.moved.max[k] - TOL);

/** The parameters (0…1, ascending, away from the ends) where segment p→q enters and leaves a zone's box. */
export function boxCuts(z, p, q) {
  let t0 = 0, t1 = 1;
  for (let k = 0; k < 3; k++) {
    const d = q[k] - p[k], lo = z.box.min[k], hi = z.box.max[k];
    if (Math.abs(d) <= TOL) { if (p[k] < lo - TOL || p[k] > hi + TOL) return []; continue; }
    let a = (lo - p[k]) / d, b = (hi - p[k]) / d;
    if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, b);
    if (t0 > t1) return [];
  }
  const L = len(sub(q, p));
  return [t0, t1].filter((s, i, all) => s * L > TOL && (1 - s) * L > TOL && (!i || (s - all[0]) * L > TOL));
}

/** Does zone z take any point of definition d (placed with world matrix W, everything below it too)? */
function reaches(model, z, d, W, depth = 0) {
  if (d.mesh) {
    const b = model.bbox(d, W);
    return !!b && [0, 1, 2].every((k) => b.min[k] <= z.box.max[k] + TOL && b.max[k] >= z.box.min[k] - TOL);
  }
  const P = new Map([...d.verts].map(([id, p]) => [id, apply(W, p)]));
  for (const p of P.values()) if (inside(z, p)) return true;
  for (const e of d.edges.values()) if (boxCuts(z, P.get(e.a), P.get(e.b)).length) return true;
  if (depth < 32) for (const i of d.insts.values()) {
    const c = !i.zone && model.def(i.def);
    if (c && reaches(model, z, c, mmul(W, i.m), depth + 1)) return true;
  }
  return false;
}
function selReaches(model, z, def, sel, vs) {
  for (const v of vs) if (inside(z, def.verts.get(v))) return true;
  for (const e of def.edges.values()) if (vs.has(e.a) && vs.has(e.b) && boxCuts(z, def.verts.get(e.a), def.verts.get(e.b)).length) return true;
  for (const s of sel) {
    if (s.t !== 'i') continue;
    const inst = def.insts.get(s.id), d = inst && !inst.zone && model.def(inst.def);
    if (d && reaches(model, z, d, inst.m)) return true;
  }
  return false;
}

/** Cut the edges among `vs` where they cross a zone, move the points, triangulate what stops being flat. */
function mapVerts(def, vs, W, map, zones) {
  if (!vs.size) return;
  const P = (v) => apply(W, def.verts.get(v));
  const Wi = invert(W);
  // 1 cut the edges at the zone boxes
  for (const eid of [...def.edges.keys()]) {
    const e = def.edges.get(eid);
    if (!e || !vs.has(e.a) || !vs.has(e.b)) continue;
    const A = P(e.a), B = P(e.b);
    const cuts = zones.flatMap((z) => boxCuts(z, A, B)).sort((a, b) => a - b);
    let at = eid, from = e.a;
    const end = e.b;
    for (const s of cuts) {
      const v = vAdd(def, apply(Wi, add(A, [(B[0] - A[0]) * s, (B[1] - A[1]) * s, (B[2] - A[2]) * s])));
      splitEdge(def, at, v);
      vs.add(v);
      from = v;
      for (const [id, x] of def.edges) if ((x.a === from && x.b === end) || (x.a === end && x.b === from)) at = id;
    }
  }
  // a scale may not push a scaled point into a held block
  for (const v of vs) {
    const q = map(P(v));
    if (!q.z && zones.some((z) => strictly(z, q.p))) fail('m3d.zone.too_small');
  }
  // 2 the triangles as they are now, then move
  const touched = [...def.faces].filter(([, f]) => f.loops.some((l) => l.some((v) => vs.has(v))));
  const before = new Map(touched.map(([fid, f]) => [fid, faceTris(def, f)]));
  const to = new Map([...vs].map((v) => [v, map(P(v))]));
  // an edge between a held point and a scaled one may not turn round
  for (const e of def.edges.values()) {
    if (!vs.has(e.a) || !vs.has(e.b)) continue;
    const a = P(e.a), b = P(e.b), qa = to.get(e.a).p, qb = to.get(e.b).p;
    if (to.get(e.a).z === to.get(e.b).z) continue;
    for (let k = 0; k < 3; k++) if ((b[k] - a[k] > TOL && qb[k] - qa[k] < TOL) || (b[k] - a[k] < -TOL && qb[k] - qa[k] > -TOL)) fail('m3d.zone.too_small');
  }
  for (const [v, q] of to) def.verts.set(v, apply(Wi, q.p));
  // 3 curves: moved whole they keep their points; stretched in part they are no longer editable
  for (const [cid, sp] of def.splines) {
    const own = [...def.edges.values()].filter((e) => e.curve === cid);
    const ids = [...new Set(own.flatMap((e) => [e.a, e.b]))];
    if (!ids.some((v) => vs.has(v))) continue;
    const z = to.get(ids[0])?.z;
    if (ids.every((v) => vs.has(v) && to.get(v).z === z)) sp.pts = sp.pts.map((p) => apply(Wi, map(apply(W, p), z ?? null).p));
    else def.splines.delete(cid);
  }
  // 4 faces: a hole must stay inside its face; a face bent out of its plane folds into triangles
  for (const [fid] of touched) {
    const f = def.faces.get(fid);
    if (!f) continue;
    const pl = facePlane(def, f);
    const flat = len(pl.n) && f.loops.every((l) => l.every((v) => Math.abs(dot(pl.n, def.verts.get(v)) - pl.d) <= TOL * len(pl.n)));
    if (flat) {
      if (f.loops.length > 1 && !holesInside(def, f, pl.n)) fail('m3d.zone.too_small');
      continue;
    }
    def.faces.delete(fid);
    for (const tri of before.get(fid)) fAdd(def, [tri], f.color, undefined, f.hidden);
  }
  cleanup(def);
}
function holesInside(def, f, n) {
  const fr = frame(norm(n));
  const outer = f.loops[0].map((v) => to2(fr, def.verts.get(v)));
  return f.loops.slice(1).every((l) => l.every((v) => {
    const p = to2(fr, def.verts.get(v));
    let c = false;
    for (let i = 0, j = outer.length - 1; i < outer.length; j = i++) {
      const a = outer[i], b = outer[j];
      if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
    }
    return c;
  }));
}

/** An instance in `parent` (parent's coordinates → the open group's: W) that a zone reaches, or not. */
function mapInst(model, parent, iid, W, ctx, depth) {
  const inst = parent.insts.get(iid), d = model.def(inst.def);
  if (!d) return;
  const M = mmul(W, inst.m), Wi = invert(W);
  const hit = ctx.zones.filter((z) => reaches(model, z, d, M));
  if (!hit.length) { inst.m = mmul(Wi, mmul(ctx.m4, M)); return; }
  const bb = model.bbox(d, M);
  const whole = hit.find((z) => inside(z, bb.min) && inside(z, bb.max));
  if (whole) { inst.m = mmul(Wi, mmul(translation(ctx.shift(whole)), M)); return; }
  if (d.mesh) fail('m3d.zone.mesh', { name: d.name });
  if (d.dyn || isStacked(d) || (Array.isArray(d.mods) && d.mods.length)) fail('m3d.zone.worked_out', { name: d.name });
  if (depth > 32) return;
  // this placement alone changes: a definition other placements use is copied first
  if ((model.instanceCounts().get(d.id) || 0) > 1) model.makeUnique(parent, iid);
  const own = model.def(parent.insts.get(iid).def);
  for (const cid of [...own.insts.keys()]) {
    const child = own.insts.get(cid);
    if (!child.zone) { mapInst(model, own, cid, M, ctx, depth + 1); continue; }
    // a zone inside the object moves with its centre, in this group's coordinates
    const cd = model.def(child.def), b = cd && model.bbox(cd, mmul(M, child.m));
    if (!b) continue;
    const c = [0, 1, 2].map((k) => (b.min[k] + b.max[k]) / 2);
    const z = ctx.zones.find((q) => [0, 1, 2].every((k) => Math.abs(q.c[k] - c[k]) <= TOL));
    child.m = mmul(invert(M), mmul(z ? translation(ctx.shift(z)) : ctx.m4, mmul(M, child.m)));
  }
  mapVerts(own, new Set(own.verts.keys()), M, ctx.map, ctx.zones);
}

export function scaleSel(model, def, sel, m4) {
  const picked = sel.filter((s) => s.t === 'i' && def.insts.get(s.id)?.zone);
  const others = sel.filter((s) => !(s.t === 'i' && def.insts.get(s.id)?.zone));
  // zones scaled on their own are being resized: an ordinary scale
  if (!others.some((s) => s.t === 'e' || s.t === 'f' || s.t === 'i')) return transformSel(def, sel, m4);
  const vs = selVerts(def, others);
  const zones = findZones(model, def, others).filter((z) => selReaches(model, z, def, others, vs));
  if (!zones.length) return transformSel(def, sel, m4);
  for (let i = 0; i < zones.length; i++) for (let j = i + 1; j < zones.length; j++) {
    const a = zones[i].box, b = zones[j].box;
    if ([0, 1, 2].every((k) => a.min[k] <= b.max[k] + TOL && b.min[k] <= a.max[k] + TOL)) fail(zones[i].name === zones[j].name ? 'm3d.zone.overlap_copies' : 'm3d.zone.overlap', { a: zones[i].name, b: zones[j].name });
  }
  const shift = (z) => sub(apply(m4, z.c), z.c);
  for (const z of zones) z.moved = { min: add(z.box.min, shift(z)), max: add(z.box.max, shift(z)) };
  // p → {p: where it goes, z: the zone holding it (or null)}; `force` keeps a curve's points with their curve
  const map = (p, force) => {
    const z = force !== undefined ? force : zones.find((q) => inside(q, p)) || null;
    return { p: z ? add(p, shift(z)) : apply(m4, p), z };
  };
  const ctx = { zones, m4, map, shift };
  // selected zones move as blocks too (their boxes are read before anything moves)
  const carried = new Set(zones.filter((z) => z.parent === def).map((z) => z.iid));
  for (const s of picked) {
    if (carried.has(s.id)) continue;
    const inst = def.insts.get(s.id), d = model.def(inst.def), b = d && model.bbox(d, inst.m);
    if (b) { const c = [0, 1, 2].map((k) => (b.min[k] + b.max[k]) / 2); inst.m = mmul(translation(sub(apply(m4, c), c)), inst.m); }
  }
  mapVerts(def, vs, ident(), map, zones);
  for (const s of others) if (s.t === 'i') mapInst(model, def, s.id, ident(), ctx, 1);
  for (const id of carried) { const inst = def.insts.get(id), z = zones.find((q) => q.parent === def && q.iid === id); inst.m = mmul(translation(shift(z)), inst.m); }
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * scale-extra.js — what Scale (MW.612, model-xform.js) does besides the elements: notes, dimensions, spot levels and marks
 * (plan-annos.js), drafting lines, arcs, hatches, regions and detail pieces (drafting.js), room and area tags, pictures and
 * PDF pages placed on the plan, traced drawings and curtain walls (MW.757; pipe and duct runs are scale-runs.js), room separators, reference planes, model lines, grid lines, the points that hold rooms, floors,
 * ceilings and roofs, and "Scale sizes too" (wall thickness, door and window size, column and beam sections). No DOM:
 * bin/test-bimcraft.mjs --scale runs it in Node. Plan mm in each level's own axes; `f` is scaling(base, k) from xform.js.
 *
 *   classifyScale(w, { ids, level, whole, pictures, elements }) → extra   what of a pick (express ids) Scale can take besides
 *       the elements, and what it leaves, by name. whole = the whole floor plan: everything on the levels of `elements` and `level`.
 *   extraCount(extra) → how many things Scale would change besides the elements
 *   seedPlan(w, wallGuids) → apply(f)          read BEFORE the walls change: the rooms (floors, …) whose walls are all scaled
 *   scaleExtrasIn(w, extra, f, ctx)            inside the Scale op; ctx = { copy, gid, copyOf, textHeight, scaledRooms, touchedRooms, storeys, left, sizes, report }
 *   sizedOpening(o, wallHeight, k, report) · scaleSizesIn(w, targets, k, report)   "Scale sizes too"
 */
import { readPlanAnnos, savePlanAnnoIn, refPoint, planContext, ANNO_PSET } from './plan-annos.js';
import { readDrafting, xformDraftingIn, isUpright } from './drafting.js';
import { readTags, changeTag, targetsOf, readBounds, changeBound, addBound, readAreas, areaLoops, AREA_PSET } from './room-bounds.js';
import { readPictures, scalePictureIn } from './model-picture.js';
import { readRefPlanes, setRefPlaneIn, copyRefPlaneIn, readModelLines, setModelLinePointsIn, localOf, readModelTexts } from './model-workplane.js';
import { fromPlane } from './workplane/plane.js';
import { readGrids, toPlan, changeGridAxisIn } from './model-grids.js';
import { readDerived, storeyLoops, ROOM_PSET, FLOOR_PSET, CEILING_PSET, ROOF_PSET } from './model-slabs.js';
import { loopAt } from './model-rooms.js';
import { readWalls, updateWall, wallType, typeName } from './model-walls.js';
import { writeAssembly, readAssemblies } from './wall-assemblies.js';
import { readOpenings } from './model-openings.js';
import { readColumns, remakeColumn } from './model-columns.js';
import { readBeams, remakeBeam } from './model-beams.js';
import { readRuns, RUN_PSET } from './mep-model.js';
import { readLinks } from './model-links.js';
import { readUnderlays, scaleUnderlayIn } from './model-trace.js';
import { readCurtains, setCurtainIn, copyCurtainIn } from './model-curtain.js';
import { linesAtSpacing } from './curtain/layout.js';
import { scaleTop } from './curtain-top.js';   // MW.1408
import { wallGeom } from './model-arcs.js';
import { pinGuard } from './pin-core.js';
import { val, ids as idsOf } from './ifc-util.js';
import { round } from './model-write.js';
import { t as tr } from './i18n.js';

const PLAN_VIEW = /^(plan|rcp|callout):/;
const safe = (fn, d = []) => { try { return fn() || d; } catch (e) { console.error(e); return d; } };
const EMPTY = () => ({ annos: [], drafting: [], tags: [], pictures: [], bounds: [], refplanes: [], lines: [], grids: [], curtains: [], underlays: [], gridStorey: null, left: [] });
export const extraCount = (x) => (x ? x.annos.length + x.drafting.length + x.tags.length + x.pictures.length + x.bounds.length + x.refplanes.length + x.lines.length + x.grids.length + x.curtains.length + x.underlays.length : 0);

/** The express ids that stand under another: a curtain wall's panels, a stair's flights, an opening in its wall, a covering on it. → Map(child → parent) */
function parents(w) {
  const m = new Map();
  for (const rid of safe(() => idsOf(w.api, w.mid, 'IFCRELAGGREGATES'))) { const r = w.api.GetLine(w.mid, rid, false); for (const h of r.RelatedObjects || []) m.set(h.value, r.RelatingObject?.value); }
  for (const rid of safe(() => idsOf(w.api, w.mid, 'IFCRELCOVERSBLDGELEMENTS'))) { const r = w.api.GetLine(w.mid, rid, false); for (const h of r.RelatedCoverings || []) m.set(h.value, r.RelatingBuildingElement?.value); }
  return m;
}
/** What an element that stays is called: its IFC class in words ("Curtain Wall"), and its name when it has one. */
function leftName(w, id) {
  const l = safe(() => w.api.GetLine(w.mid, id, false), null);
  if (!l) return null;
  const cls = String(l.constructor?.name || '').replace(/^Ifc/, '').replace(/([a-z])([A-Z])/g, '$1 $2');
  if (/^(Building Storey|Building|Site|Project|Opening Element)$/.test(cls)) return null;
  if (/^Curtain Wall$/.test(cls)) return tr('model.scale.left.curtain');
  if (/^Element Assembly$/.test(cls) && safe(() => w.readPset(id, RUN_PSET), null)) return tr('model.scale.left.run');   // MW.757: a run that is not shown, so not picked
  if (/^(Duct|Pipe)/.test(cls)) return tr('model.scale.left.run');
  return cls || null;
}

/** What of a pick Scale takes besides `elements` (movables()), and what it leaves. */
export function classifyScale(w, { ids = [], level = null, whole = false, pictures = [], elements = [], copy = false } = {}) {
  const out = EMPTY();
  const pick = new Set(ids), wantPics = new Set(pictures);
  const storeys = new Set(whole ? [level, ...elements.map((e) => e.storey)].filter((x) => x !== null && x !== undefined) : []);
  const known = new Set();
  const take = (id, storey, views = true) => { known.add(id); return views && (pick.has(id) || (whole && storeys.has(storey))); };
  for (const a of safe(() => readPlanAnnos(w))) if (take(a.id, a.storey, !a.issue && PLAN_VIEW.test(a.view || ''))) out.annos.push(a.guid);
  for (const d of safe(() => readDrafting(w))) if (take(d.id, d.storey, !isUpright(d.view) && PLAN_VIEW.test(d.view))) out.drafting.push(d.guid);
  for (const x of safe(() => readTags(w))) if (take(x.id, x.storey)) { if (copy) { if (pick.has(x.id) || whole) out.left.push(tr('model.scale.left.tagcopy')); } else out.tags.push(x.guid); }
  for (const p of safe(() => readPictures(w))) {
    known.add(p.id);
    const picked = wantPics.has(p.guid) || pick.has(p.id) || (whole && storeys.has(p.storey) && !p.hidden);
    if (!picked) continue;
    if (p.plane === 'vertical') out.left.push(tr('model.scale.left.upright', { name: p.name }));
    else if (p.locked) out.left.push(tr('model.scale.left.locked', { name: p.name }));
    else if (copy) out.left.push(tr('model.scale.left.piccopy', { name: p.name }));
    else out.pictures.push(p.guid);
  }
  // separators and area boundary lines: one that lies on a wall follows the wall by itself
  for (const b of safe(() => readBounds(w))) if (take(b.id, b.storey) && (!b.wall || b.wall === '-')) out.bounds.push(b.guid);
  for (const r of safe(() => readRefPlanes(w))) if (take(r.id, r.storey) && Math.abs(r.frame.y[2]) >= 0.999) out.refplanes.push(r.guid);
  for (const l of safe(() => readModelLines(w))) if (take(l.id, l.storey) && Math.abs(l.frame.n[2]) >= 0.999) out.lines.push(l.guid);
  // grid lines: a grid picked on the plan, or every line with the whole floor plan
  const at = level ?? elements[0]?.storey ?? null;
  if (at !== null) {
    for (const g of safe(() => toPlan(w, at, readGrids(w)))) {
      known.add(g.id);
      if (g.own && (whole || pick.has(g.id))) for (const x of g.axes) if (x.tag) out.grids.push(x.tag);
    }
    out.gridStorey = safe(() => w.guidOf(at), null);
    if (copy && out.grids.length) { out.left.push(tr('model.scale.left.gridcopy')); out.grids = []; }
  }
  // curtain systems (MW.757): drawn along a line and standing upright; one laid on a face stays with that face and is named
  for (const c of safe(() => readCurtains(w))) {
    const mine = [c.id, ...c.parts];
    for (const id of mine) known.add(id);
    if (!(mine.some((id) => pick.has(id)) || (whole && storeys.has(c.storey)))) continue;
    if (c.source === 'line' && Math.abs(c.frame.y[2]) >= 0.999) out.curtains.push(c.guid);
    else out.left.push(tr('model.scale.left.facecurtain'));
  }
  // drawings kept under the plan: with the whole floor plan of their level, or when picked
  for (const u of safe(() => readUnderlays(w))) {
    known.add(u.id);
    if (!(pick.has(u.id) || (whole && storeys.has(u.storey)))) continue;
    if (copy) out.left.push(tr('model.scale.left.underlaycopy', { name: u.name })); else out.underlays.push(u.guid);
  }
  if (copy && elements.some((e) => e.kind === 'equipment')) out.left.push(tr('model.scale.left.eqcopy'));
  // what a whole floor plan holds that cannot be scaled
  for (const x of safe(() => readModelTexts(w))) if (take(x.id, x.storey)) out.left.push(tr('model.scale.left.modeltext'));
  if (whole) {
    for (const l of safe(() => readLinks(w))) out.left.push(tr('model.scale.left.link', { name: l.name }));
    for (const r of safe(() => readRuns(w))) if (storeys.has(r.storey)) for (const id of [r.id, ...(r.parts || [])]) pick.add(id);
  }
  // the rest of the pick: what follows its wall or room says nothing; anything else is named
  const taken = new Set();
  for (const e of elements) for (const id of e.ids || [w.byGuid(e.guid)]) taken.add(id);
  const walls = safe(() => readWalls(w)), wallGuids = new Set(elements.filter((e) => e.kind === 'wall').map((e) => e.guid));
  for (const o of safe(() => readOpenings(w, null, walls))) { known.add(o.id); if (wallGuids.has(o.wallGuid)) { taken.add(o.id); taken.add(o.opening && w.byGuid(o.opening)); } else if (pick.has(o.id)) out.left.push(tr('model.scale.left.opening')); }
  const D = safe(() => readDerived(w), { spaces: [], floors: [], ceilings: [], roofs: [] });
  for (const x of [...D.spaces, ...D.floors, ...D.ceilings, ...D.roofs, ...safe(() => readAreas(w))]) known.add(x.id);
  const up = parents(w), said = new Set();
  for (const id of pick) {
    if (known.has(id) || taken.has(id)) continue;
    let top = id, done = false;
    for (let n = 0; n < 8 && up.has(top) && !done; n++) { const p = up.get(top); if (taken.has(p)) done = true; else if (/Building|Site|Project/i.test(String(safe(() => w.api.GetLine(w.mid, p, false), {}).constructor?.name || ''))) break; else top = p; }
    if (done || taken.has(top) || known.has(top) || said.has(top)) continue;
    said.add(top);
    const l = safe(() => w.api.GetLine(w.mid, top, false), null);
    if (l && /IfcAnnotation|IfcGrid|IfcVirtualElement/i.test(l.constructor?.name || '')) continue;   // automatic dimensions and other annotations follow what they measure
    const name = leftName(w, top);
    if (name) out.left.push(name);
  }
  return out;
}
/** "curtain wall (2), Duct": the names of what stays, counted. */
export function leftWords(list) {
  const n = new Map();
  for (const x of list) n.set(x, (n.get(x) || 0) + 1);
  return [...n].map(([k, c]) => (c > 1 ? k + ' (' + c + ')' : k)).join(', ');
}

// ------------------------------------------------------------------------------------------------------- what holds rooms
const nearSeg = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy; const s = L2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)) : 0; return Math.hypot(p[0] - a[0] - dx * s, p[1] - a[1] - dy * s); };
/** Is every corner and edge middle of `loop` on one of these walls? */
function bounded(loop, lines) {
  const P = loop.poly;
  return !!P?.length && P.every((p, i) => { const q = P[(i + 1) % P.length]; return [p, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]].every((s) => lines.some((l) => l.pts.some((a, k) => k && nearSeg(s, l.pts[k - 1], a) <= l.t * 0.75 + 30))); });
}
/**
 * A room, floor, ceiling, roof or area is found again by the point kept with it. When every wall round it is scaled, that point
 * is scaled too, so the room keeps its number, name and tag wherever the walls land. Read BEFORE the walls change.
 * → apply(f) → { moved: express ids whose point moved, touched: ids with only some of their walls scaled }.
 */
export function seedPlan(w, wallGuids, bounds = []) {
  const set = new Set(wallGuids), walls = safe(() => readWalls(w)), moves = [];
  const touched = new Set();
  if (!set.size && !bounds.length) return () => ({ moved: new Set(), touched });
  const D = safe(() => readDerived(w), { spaces: [], floors: [], ceilings: [], roofs: [] }), areas = safe(() => readAreas(w)), byStorey = new Map();
  const lineOf = (x) => { if (!x.bulge) return { pts: [x.a, x.b], t: x.t }; const g = wallGeom(x), n = 16; return { pts: Array.from({ length: n + 1 }, (_, i) => g.at(g.len * i / n, 0)), t: x.t }; };
  const sep = safe(() => readBounds(w)), bset = new Set(bounds);
  const ofStorey = (st) => {
    if (!byStorey.has(st)) {
      const here = walls.filter((x) => x.storey === st);
      const lines = [...here.filter((x) => set.has(x.guid)).map(lineOf), ...sep.filter((b) => b.storey === st && bset.has(b.guid)).map((b) => ({ pts: [b.a, b.b], t: 0 }))];
      byStorey.set(st, { lines, all: here.length > 0 && here.every((x) => set.has(x.guid)), loops: safe(() => storeyLoops(w, st), { rooms: [], outlines: [] }) });
    }
    return byStorey.get(st);
  };
  const add = (x, pset, loops, whole) => {
    const S = ofStorey(x.storey);
    if (!x.seed?.every(Number.isFinite)) return;
    const loop = loopAt(loops(S), x.seed);
    if (whole ? S.all : S.all || (loop && bounded(loop, S.lines))) moves.push({ id: x.id, pset, seed: x.seed, points: pset === ROOF_PSET ? x.points : null });
    else if (loop && loop.poly.some((p, i) => { const q = loop.poly[(i + 1) % loop.poly.length], mid = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; return S.lines.some((l) => l.pts.some((a, k) => k && nearSeg(mid, l.pts[k - 1], a) <= l.t * 0.75 + 30)); })) touched.add(x.id);
  };
  for (const [list, pset] of [[D.spaces, ROOM_PSET], [D.floors, FLOOR_PSET], [D.ceilings, CEILING_PSET], [D.roofs, ROOF_PSET]]) for (const x of list) add(x, pset, (S) => (x.mode === 'building' || pset === ROOF_PSET ? S.loops.outlines : S.loops.rooms), false);
  for (const a of areas) add(a, AREA_PSET, () => safe(() => areaLoops(w, a.storey, a.scheme, sep)), false);
  return (f) => {
    for (const m of moves) {
      const q = f.pt(m.seed);
      w.upsertPset(m.id, m.pset, [['SeedX', 'IFCLENGTHMEASURE', round(w.u(q[0]))], ['SeedY', 'IFCLENGTHMEASURE', round(w.u(q[1]))],
        ...(m.points ? [['Points', 'IFCTEXT', m.points.map((p) => f.pt(p)).map((p) => `${round(w.u(p[0]), 4)},${round(w.u(p[1]), 4)}`).join(';')]] : [])]);   // MW.1654
    }
    return { moved: new Set(moves.map((m) => m.id)), touched };
  };
}

// ------------------------------------------------------------------------------------------------------------ the extras
const levelGuid = (w, st) => val(w.api.GetLine(w.mid, st, false).GlobalId);

/** One note, dimension, spot level or mark as it is after f: → the spec to save, or null when a copy of it cannot be made. */
function annoAfter(w, a, f, ctx, ctxOf) {
  const k = f.k, spec = JSON.parse(JSON.stringify(a)), c = ctxOf(a.storey), copy = ctx.copy;
  const freeAt = (p) => ({ k: 'p', p: f.pt(p) });
  const ref = (R) => {
    if (!R) return R;
    if (R.k === 'p') return freeAt(R.p);
    if (!copy) return R;   // it stays on what it was picked on, which carries it
    const to = R.k === 'w' ? ctx.copyOf(R.wall) : R.k === 'o' ? ctx.copyOf(R.open) : R.k === 'c' ? ctx.copyOf(R.col) : null;
    if (to) return { ...R, ...(R.k === 'w' ? { wall: to } : R.k === 'o' ? { open: to } : { col: to }), c: R.c ? f.pt(R.c) : undefined };
    const r = refPoint(R, c, a.storey);
    return r ? freeAt(r.p) : null;
  };
  if (a.kind === 'mark') {   // a mark keeps its place beside its element
    if (!copy) return spec;
    const R = a.ref, to = R.k === 'o' ? ctx.copyOf(R.open) : R.k === 'w' ? ctx.copyOf(R.wall) : null;
    return to ? { ...spec, ref: { ...R, ...(R.k === 'o' ? { open: to } : { wall: to }) } } : null;
  }
  if (a.kind === 'angle' && a.mode === 'walls') {
    spec.r = a.r * k;
    if (copy) { const two = a.walls.map((g) => ctx.copyOf(g)); if (!two.every(Boolean)) return null; spec.walls = two; }
    return spec;
  }
  if (spec.refs) { spec.refs = spec.refs.map(ref); if (spec.refs.some((r) => !r)) return null; }
  if (spec.along) { spec.along = spec.along.map(ref); if (spec.along.some((r) => !r)) delete spec.along; }   // MW.1698
  if (spec.ref) { spec.ref = ref(spec.ref); if (!spec.ref) return null; }
  if (a.kind === 'angle') spec.r = a.r * k;
  if (a.kind === 'dim' || a.kind === 'chain') spec.offset = a.offset * k;
  if (a.kind === 'text') { spec.p = f.pt(a.p); if (ctx.textHeight) spec.size = (a.size || 1) * k; }
  return spec;
}

/**
 * MW.757: a curtain system drawn along a line, after Scale: its base line goes to its scaled place, its height stays. A grid set
 * out every so much is set out again at the same spacing over the new length (k times the spacing with sizes); grid lines placed
 * one by one keep their share of the length. With sizes, mullion sections and panel thickness grow too.
 */
export function scaledCurtain(w, c, f, sizes = false) {
  const k = f.k, L = localOf(w, c.storey), p = L.P(c.frame.o), q = f.pt(p), X = L.D([1, 0, 0]), Y = L.D([0, 1, 0]), dx = q[0] - p[0], dy = q[1] - p[1];
  const o = [c.frame.o[0] + dx * X[0] + dy * X[1], c.frame.o[1] + dx * Y[0] + dy * Y[1], c.frame.o[2]];
  const outline = c.outline.map(([u, v]) => [u * k, v]), us = outline.map((x) => x[0]);
  const spacingU = c.spacingU > 1 && sizes ? c.spacingU * k : c.spacingU;
  const linesU = c.spacingU > 1
    ? linesAtSpacing(Math.min(...us), Math.max(...us), spacingU).map((l, i) => ({ at: l.at, m: (c.linesU[i] ?? c.linesU[c.linesU.length - 1])?.m ?? true }))
    : c.linesU.map((l) => ({ at: l.at * k, m: l.m }));
  const grown = (v) => Math.round(v * k * 10) / 10;
  return { ...c, frame: { ...c.frame, o }, outline, linesU, spacingU, topProfile: scaleTop(c.topProfile, k),
    ...(sizes ? { mullion: { width: grown(c.mullion.width), depth: grown(c.mullion.depth) }, panel: { thickness: grown(c.panel.thickness) } } : {}) };
}

export function scaleExtrasIn(w, extra, f, ctx) {
  if (!extra) return [];
  const made = [], done = (id) => made.push(id);
  const ctxs = new Map(), ctxOf = (st) => { if (!ctxs.has(st)) ctxs.set(st, planContext(w, st)); return ctxs.get(st); };
  const pin = (id) => { if (!ctx.copy) pinGuard(w, id); };
  const want = new Set(extra.annos);
  for (const a of safe(() => readPlanAnnos(w))) {
    if (!want.has(a.guid) || a.storey === null) continue;
    pin(a.id);
    const spec = annoAfter(w, a, f, ctx, ctxOf);
    if (!spec) { ctx.left.push(tr('model.scale.left.annocopy')); continue; }
    const r = savePlanAnnoIn(w, { ...spec, level: levelGuid(w, a.storey), guid: ctx.copy ? undefined : a.guid });
    w.upsertPset(r.id, ANNO_PSET, [['Geometry', 'IFCTEXT', '']]);   // its curves in the file are drawn again from where it now is
    done(r.id);
  }
  const dset = new Set(extra.drafting);
  for (const d of safe(() => readDrafting(w))) {
    if (!dset.has(d.guid)) continue;
    pin(d.id);
    ctx.storeys.add(d.storey);
    done(xformDraftingIn(w, d, f, ctx.copy ? { guid: ctx.gid(d.guid), level: levelGuid(w, d.storey) } : null));
  }
  for (const p of extra.pictures) done(scalePictureIn(w, p, f));
  for (const u of extra.underlays) done(scaleUnderlayIn(w, u, f));
  if (extra.curtains.length) {
    const cset = new Set(extra.curtains);
    for (const c of readCurtains(w)) {
      if (!cset.has(c.guid)) continue;
      pin(c.id);
      ctx.storeys.add(c.storey);
      const next = scaledCurtain(w, c, f, ctx.sizes);
      done(ctx.copy ? copyCurtainIn(w, next, ctx.gid(c.guid)) : setCurtainIn(w, next));
    }
    if (!ctx.sizes && ctx.report) ctx.report.spacing = extra.curtains.length;
  }
  const bset = new Set(extra.bounds);
  for (const b of safe(() => readBounds(w))) {
    if (!bset.has(b.guid)) continue;
    pin(b.id);
    ctx.storeys.add(b.storey);
    if (ctx.copy) done(addBound(w, { kind: b.kind, a: f.pt(b.a), b: f.pt(b.b), storey: b.storey, scheme: b.scheme }).id);
    else { changeBound(w, b.guid, { a: f.pt(b.a), b: f.pt(b.b) }); done(b.id); }
  }
  const rset = new Set(extra.refplanes);
  for (const r of safe(() => readRefPlanes(w))) {
    if (!rset.has(r.guid)) continue;
    pin(r.id);
    const Lc = localOf(w, r.storey), p0 = Lc.P(fromPlane(r.frame, 0, r.base)), q0 = f.pt(p0), ax = Lc.D([1, 0, 0]), ay = Lc.D([0, 1, 0]);
    const dx = q0[0] - p0[0], dy = q0[1] - p0[1], o = [r.frame.o[0] + dx * ax[0] + dy * ax[1], r.frame.o[1] + dx * ay[0] + dy * ay[1], r.frame.o[2]];
    const next = { ...r, frame: { ...r.frame, o }, length: r.length * f.k };
    if (ctx.copy) done(copyRefPlaneIn(w, next, ctx.gid(r.guid))); else done(setRefPlaneIn(w, next));
  }
  const lset = new Set(extra.lines);
  for (const l of safe(() => readModelLines(w))) {
    if (!lset.has(l.guid)) continue;
    pin(l.id);
    // the base point in the line's own plane: a uniform scale commutes with the way the plane lies over the plan
    const Lc = localOf(w, l.storey), at = (u, v) => Lc.P(fromPlane(l.frame, u, v)), o = at(0, 0), ex = at(1000, 0), ey = at(0, 1000);
    const uv = (e) => 1000 * ((f.centre[0] - o[0]) * (e[0] - o[0]) + (f.centre[1] - o[1]) * (e[1] - o[1])) / ((e[0] - o[0]) ** 2 + (e[1] - o[1]) ** 2);
    const c = [uv(ex), uv(ey)];
    done(setModelLinePointsIn(w, l, l.pts.map((p) => [c[0] + (p[0] - c[0]) * f.k, c[1] + (p[1] - c[1]) * f.k]), ctx.copy ? ctx.gid(l.guid) : null));
  }
  if (extra.grids.length) {
    const st = w.byGuid(extra.gridStorey), want2 = new Set(extra.grids);
    const axes = safe(() => toPlan(w, st, readGrids(w))).filter((g) => g.own).flatMap((g) => g.axes).filter((x) => want2.has(x.tag));
    for (const x of axes) changeGridAxisIn(w, x.tag, { a: f.pt(x.a), b: f.pt(x.b), storey: extra.gridStorey });
  }
  // tags last: a tag stands at an offset from its room's point
  const tset = new Set(extra.tags);
  if (tset.size) {
    const T = targetsOf(w);
    for (const x of safe(() => readTags(w))) {
      if (!tset.has(x.guid)) continue;
      pin(x.id);
      const target = T.get(x.target);
      if (!target) continue;
      const base = target.at || x.anchor;
      // the room is scaled with it: the tag keeps its share of the room. Only some of its walls scaled: the tag stays where it is
      // in the room. The room stays: the tag itself goes to its scaled place.
      if (ctx.touchedRooms.has(target.id)) { done(x.id); continue; }
      const scaled = ctx.scaledRooms.has(target.id);
      const to = scaled || !base ? [x.offset[0] * f.k, x.offset[1] * f.k] : (() => { const q = f.pt(x.at); return [q[0] - base[0], q[1] - base[1]]; })();
      changeTag(w, x.guid, { offset: to });
      done(x.id);
    }
  }
  return made;
}

// ------------------------------------------------------------------------------------------------------- Scale sizes too
const t1 = (v) => Math.round(v * 10) / 10;
/** The wall type whose layers are k times these: made once in the project, used again by name. */
function scaledType(w, key, k, made) {
  if (made.has(key)) return made.get(key);
  const base = wallType(key, w);
  if (!base) return null;
  const word = String(Math.round(k * 1000) / 1000);
  const nk = ('wall-' + String(key).replace(/^wall-/, '').replace(/[^A-Za-z0-9_-]/g, '-')).slice(0, 66) + '-x' + word.replace('.', '_').slice(0, 10);
  const have = readAssemblies(w);
  if (!have.some((x) => x.key === nk)) {
    const layers = base.layers.map((l) => ({ ...l, t: t1(l.t * k) }));
    const stem = (typeName(base) + ' ×' + word).slice(0, 94), taken = new Set(have.map((x) => x.name.toLowerCase()));
    let name = stem;
    for (let i = 2; taken.has(name.toLowerCase()); i++) name = stem + ' ' + i;
    writeAssembly(w, { ...base, key: nk, name, layers, custom: true });
  }
  made.set(key, nk);
  return nk;
}
/**
 * A door or window after "Scale sizes too": k times as wide and as high about the same scaled middle, no taller than its wall
 * leaves room for. A Library door or window keeps its own size. → { offset, width, height }
 */
export function sizedOpening(o, wallHeight, k, report = {}) {
  const mid = (o.offset + o.width / 2) * k;
  if (o.library) { report.kept = (report.kept || 0) + 1; return { offset: mid - o.width / 2, width: o.width, height: o.height }; }
  const width = t1(o.width * k);
  let height = t1(o.height * k);
  const room = wallHeight > 0 ? t1(wallHeight - (o.sill || 0) - 1) : 0;
  if (room > 0 && height > room) { height = room; report.capped = (report.capped || 0) + 1; }
  return { offset: mid - width / 2, width, height };
}
/**
 * "Scale sizes too", after the positions: walls take a type k times as thick (a wall with two thicknesses keeps both, scaled),
 * columns and beams take sections k times as large; library items and steel sections keep their own size. Doors and windows
 * are sized with their walls (sizedOpening). `targets` = the GlobalIds now at the scaled places.
 */
export function scaleSizesIn(w, targets, k, report = {}) {
  const set = new Set(targets), types = new Map();
  for (const x of readWalls(w).filter((y) => set.has(y.guid))) {
    if (x.ts) updateWall(w, x.guid, { taper: { ts: t1(x.ts * k), te: t1(x.te * k), fix: x.fix } }, { carryJoined: false });
    else {
      const key = scaledType(w, x.typeKey, k, types);
      if (key) updateWall(w, x.guid, { typeKey: key }, { carryJoined: false });
    }
  }
  const own = (x) => x.shape === 'steel' || x.shape === 'profile';
  for (const c of readColumns(w)) {
    if (!set.has(c.guid)) continue;
    if (own(c)) report.kept = (report.kept || 0) + 1;
    else remakeColumn(w, { ...c, width: t1(c.width * k), depth: t1(c.depth * k) });
  }
  for (const b of readBeams(w)) {
    if (!set.has(b.guid)) continue;
    if (own(b)) report.kept = (report.kept || 0) + 1;
    else remakeBeam(w, { ...b, width: t1(b.width * k), depth: t1(b.depth * k), endRise: t1((b.endRise || 0) * k), blockouts: (b.blockouts || []).map((o) => Object.fromEntries(Object.entries(o).map(([key, v]) => [key, t1(v * k)]))) });   // MW.1083: the rise scales with the model; MW.1227: so do the blockouts
  }
}

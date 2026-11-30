/* SPDX-License-Identifier: Apache-2.0 */
/**
 * building-add.js — a second building in the model that is already open (0.12 FX.573, lane wizard; Discord "More DomeCraft bugs":
 * "Adding a second building erases the first. ... have it check to make sure the buildings aren't created inside one another but otherwise,
 * let users do their thing").
 *
 * New building used to open a NEW file, so a model that was open went away. With a model open it now offers "Add to this model": a new
 * IfcBuilding under the same IfcSite, with its OWN storeys, placed where the person says. This file is that, and nothing of the dialog.
 *
 *   buildingsOf(w)            → [{ id, guid, name, storeys: [expressID] }]    every IfcBuilding of the model
 *   addBuilding(w, { name, levels: [{ name, elevation, height }], at: [x, y] (mm, world), content?, guid? })
 *                             → { id, guid, storeys: [{ id, guid, name, elevation, height }] }     inside a writer's run
 *   newBuildingOp(spec)       an op for IfcEditor.modelChange: ONE undo step takes the whole building and its levels away
 *   storeyNames(existing, building, levels)   the level names, made different from the model's own (see below)
 *   uniqueBuildingName(names, wanted)         "My building" → "My building 2" when taken (a dome's job is its name: two buildings, two names)
 *
 * Levels: the new building has its own storeys (an IfcBuildingStorey belongs to one building). BimCraft's Levels panel lists every storey of the
 * model by height, so two "Level 1" would look like one level twice: a level whose name is already used gets the building's name behind it
 * ("Level 1 (Barn)"). We chose this over sharing the first building's levels because a level of one building cannot be a level of another in IFC,
 * and a plan of "Level 1" must not show two buildings' walls under one name.
 *
 * Where: `at` is the building's origin on the site. Plain buildings (`content` false): the building's placement is moved there, so everything
 * drawn on its levels is relative to it. Buildings a method fills (`content` true: the Dome generator puts its own position on its parts, and
 * its joins compare those positions): the placement stays at the site's origin and the method is told `at`.
 *
 * Footprints (outline of each building, convex hull of what the model draws of it, plan, mm) are the model's own triangles by storey:
 *   footprintsFrom({ batches, coord, buildingOfStorey, toPlan }) → Map buildingId → [[x, y]…]   (hull, counter-clockwise)
 *   hull(points) · inside(point, hull) · overlaps(hullA, hullB) · refusal(footprints, shape) · suggestOffset(footprints, opts)
 * The check refuses only when the new footprint lies INSIDE another building's outline; touching or standing near is the person's own business.
 * What it does not see: the convex hull covers the notch of an L-shaped building (a spot in the notch is refused), and a building that
 * draws no solids yet (an empty new one) has no outline.
 *
 * DOM-free; bin/test-bimcraft.mjs --addbuilding (tools/bimcraft-test/addbuilding-test.mjs) runs it against a real model.
 */
import { op } from './model-ops.js';
import { ids, val } from './ifc-util.js';
import { LEVEL_PSET } from './model-levels.js';
import { viewerToPlan } from './model-plan.js';

const NAME = (l, id) => (l && (val(l.Name) || val(l.LongName))) || '#' + id;

/** Every IfcBuilding with its storeys (IfcRelAggregates). */
export function buildingsOf(w) {
  const out = [], byId = new Map();
  for (const id of ids(w.api, w.mid, 'IFCBUILDING')) { const l = w.api.GetLine(w.mid, id, false); const b = { id, guid: val(l.GlobalId), name: NAME(l, id), storeys: [] }; out.push(b); byId.set(id, b); }
  for (const rid of ids(w.api, w.mid, 'IFCRELAGGREGATES')) {
    const r = w.api.GetLine(w.mid, rid, false), b = byId.get(r.RelatingObject?.value);
    if (b) for (const h of r.RelatedObjects || []) b.storeys.push(h.value);
  }
  return out;
}
/** storey expressID → building expressID. */
export function buildingOfStorey(list) { const m = new Map(); for (const b of list) for (const s of b.storeys) m.set(s, b.id); return m; }

/** The site the buildings hang under: its aggregate relation, its placement, else the project. */
function siteOf(w) {
  const site = ids(w.api, w.mid, 'IFCSITE')[0] ?? null;
  const bld = new Set(ids(w.api, w.mid, 'IFCBUILDING'));
  let rel = null;
  for (const rid of ids(w.api, w.mid, 'IFCRELAGGREGATES')) {
    const r = w.api.GetLine(w.mid, rid, false), parent = r.RelatingObject?.value;
    if (parent && (site === null || parent === site) && (r.RelatedObjects || []).some((h) => bld.has(h.value))) { rel = { id: rid, parent }; break; }
  }
  if (rel) return { id: rel.parent, rel: rel.id };
  if (site !== null) return { id: site, rel: null };
  return { id: ids(w.api, w.mid, 'IFCPROJECT')[0] ?? null, rel: null };
}

/** A level name not yet used in the model; a used one gets the building's name behind it, and a number when even that is used. */
export function storeyNames(existing, building, levels) {
  const used = new Set(existing.map((s) => String(s).trim().toLowerCase())), out = [];
  for (const l of levels) {
    let n = String(l.name || '').trim() || 'Level', k = 1, cand = n;
    if (used.has(cand.toLowerCase())) cand = n + ' (' + building + ')';
    while (used.has(cand.toLowerCase())) cand = n + ' (' + building + ') ' + (++k);
    used.add(cand.toLowerCase()); out.push(cand);
  }
  return out;
}
/** "My building" → "My building 2", "My building 3" … while taken (case does not matter). */
export function uniqueBuildingName(names, wanted) {
  const used = new Set(names.map((s) => String(s).trim().toLowerCase())), base = String(wanted || '').trim() || 'Building';
  if (!used.has(base.toLowerCase())) return base;
  const m = /^(.*?)(?:\s+(\d+))?$/.exec(base), stem = m[1] || base;
  for (let k = (m[2] ? Number(m[2]) + 1 : 2); k < 10000; k++) { const c = stem + ' ' + k; if (!used.has(c.toLowerCase())) return c; }
  return base + ' ' + Date.now();
}

/** Inside a writer's run: the building, its placement, its storeys. */
export function addBuilding(w, { name, levels, at = [0, 0], content = false, guid, storeyGuids = [] } = {}) {
  if (!Array.isArray(levels) || !levels.length) throw Object.assign(new Error('new.err.levels'), { key: 'new.err.levels' });
  const site = siteOf(w);
  const sl = site.id !== null ? w.api.GetLine(w.mid, site.id, false) : null;
  const sitePl = sl && sl.ObjectPlacement ? sl.ObjectPlacement.value : null;
  const ax = content ? 0 : Number(at[0]) || 0, ay = content ? 0 : Number(at[1]) || 0;
  const bpl = w.placeAt(sitePl, ax, ay, 0, 0), g = w.gid(guid);
  const bid = w.make('IFCBUILDING', g, w.ownerHistory(), w.L(name), null, null, w.H(bpl), null, null, 'ELEMENT', null, null, null);
  w.noteGuid(g, bid);
  if (site.rel) { const r = w.touch(site.rel); r.RelatedObjects = [...(r.RelatedObjects || []), w.H(bid)]; w.write(r); }
  else if (site.id !== null) w.make('IFCRELAGGREGATES', w.guid(), w.ownerHistory(), null, null, w.H(site.id), [w.H(bid)]);
  const storeys = [];
  levels.forEach((l, i) => {
    const sp = w.placeAt(bpl, 0, 0, l.elevation, 0), sg = w.gid(storeyGuids[i]);
    const sid = w.make('IFCBUILDINGSTOREY', sg, w.ownerHistory(), w.L(l.name), null, null, w.H(sp), null, null, 'ELEMENT', w.u(l.elevation));
    w.noteGuid(sg, sid);
    w.upsertPset(sid, LEVEL_PSET, [['Height', 'IFCPOSITIVELENGTHMEASURE', w.u(l.height)]]);
    storeys.push({ id: sid, guid: sg, name: l.name, elevation: l.elevation, height: l.height });
  });
  w.make('IFCRELAGGREGATES', w.guid(), w.ownerHistory(), null, null, w.H(bid), storeys.map((s) => w.H(s.id)));
  return { id: bid, guid: g, storeys };
}

/** An op for IfcEditor.modelChange. `spec.levels` are as they are asked; their names are made different from the model's here (storeyNames). Redo makes the same building (GlobalIds are handed out again). */
export function newBuildingOp(spec) {
  let made = null;
  const o = op((w) => {
    const have = buildingsOf(w), storeyList = ids(w.api, w.mid, 'IFCBUILDINGSTOREY').map((id) => NAME(w.api.GetLine(w.mid, id, false), id));
    const name = uniqueBuildingName(have.map((b) => b.name), spec.name);
    const levels = spec.levels.map((l, i) => ({ ...l, name: storeyNames(storeyList, name, [l])[0] }));
    // a level asked for twice in one building must stay different as well
    const seen = new Set(storeyList.map((s) => s.toLowerCase()));
    for (const l of levels) { let n = l.name, k = 1; while (seen.has(n.toLowerCase())) n = l.name + ' ' + (++k); l.name = n; seen.add(n.toLowerCase()); }
    const r = addBuilding(w, { name, levels, at: spec.at, content: !!spec.content });
    made = { ...r, name };
    const m = new Map([[r.guid, r.id]]); for (const s of r.storeys) m.set(s.guid, s.id);
    return { id: r.id, ids: [r.id, ...r.storeys.map((s) => s.id)], made: m };
  });
  const run = (ed) => o(ed);
  run.result = () => made;
  return run;
}

// ---- footprints and the check (pure) ----
const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
/** Convex hull (Andrew's monotone chain), counter-clockwise, no repeated first point. Fewer than 3 distinct points → those points. */
export function hull(points) {
  const P = [...new Map(points.filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1])).map((p) => [p[0] + '|' + p[1], [p[0], p[1]]])).values()].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (P.length < 3) return P;
  const lo = [], up = [];
  for (const p of P) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (const p of P.slice().reverse()) { while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
/** A point strictly inside a convex outline (counter-clockwise). An outline with fewer than 3 points holds nothing. */
export function inside(p, H) {
  if (!H || H.length < 3) return false;
  for (let i = 0; i < H.length; i++) if (cross(H[i], H[(i + 1) % H.length], p) <= 1e-9) return false;
  return true;
}
const segs = (H) => H.map((p, i) => [p, H[(i + 1) % H.length]]);
const properCross = (a, b, c, d) => { const d1 = cross(a, b, c), d2 = cross(a, b, d), d3 = cross(c, d, a), d4 = cross(c, d, b); return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0)); };
/** Two convex outlines share ground: a corner of one is inside the other, or their edges cross. Outlines that only touch do not. */
export function overlaps(A, B) {
  if (!A || !B || A.length < 3 || B.length < 3) return false;
  if (A.some((p) => inside(p, B)) || B.some((p) => inside(p, A))) return true;
  for (const [a, b] of segs(A)) for (const [c, d] of segs(B)) if (properCross(a, b, c, d)) return true;
  const cx = (H) => [H.reduce((s, p) => s + p[0], 0) / H.length, H.reduce((s, p) => s + p[1], 0) / H.length];
  return inside(cx(A), B) || inside(cx(B), A);   // the same outline twice
}
/** `shape` = { points: [[x, y]…] } (an outline) or { circle: [x, y, r] }. → the first building it stands inside: { building, id } or null. footprints: Map id → { name, hull }. */
export function refusal(footprints, shape) {
  const pts = shape.circle ? Array.from({ length: 24 }, (_, i) => [shape.circle[0] + shape.circle[2] * Math.cos(i * Math.PI / 12), shape.circle[1] + shape.circle[2] * Math.sin(i * Math.PI / 12)]) : (shape.points || []);
  const mine = pts.length >= 3 ? hull(pts) : pts;
  for (const [id, f] of footprints) {
    if (shape.skip && shape.skip.has(id)) continue;
    const H = f.hull || f;
    if (mine.length === 1 || mine.length === 2) { if (mine.some((p) => inside(p, H))) return { building: f.name || '', id }; continue; }
    if (overlaps(mine, H)) return { building: f.name || '', id };
  }
  return null;
}
/** Where the next building starts when the person does not say: east of everything drawn, `gap` clear (a starting figure of ours: 6 m); with nothing drawn yet, `step` (30 m) east for each building already there. → [x, y] mm */
export function suggestOffset(footprints, { gap = 6000, step = 30000, count = 0 } = {}) {
  let maxX = -Infinity, y = 0, any = false;
  for (const f of footprints.values()) { const H = f.hull || f; if (!H || !H.length) continue; any = true; for (const p of H) maxX = Math.max(maxX, p[0]); }
  if (any) { const ys = [...footprints.values()].flatMap((f) => (f.hull || f).map((p) => p[1])); y = (Math.min(...ys) + Math.max(...ys)) / 2; y = Math.round(y / 100) * 100; return [Math.ceil((maxX + gap) / 100) * 100, y]; }
  return [count * step, 0];
}

/**
 * The outline of each building from the model's triangles. batches = the loaded model's batches ({ positions (viewer, Y up, m), indices, storey }),
 * coord = the model's coordination matrix, toPlan(coord, worldIdentity) = model-plan.js viewerToPlan, buildingOfStorey = Map storey → building,
 * names = Map building → name. → Map building → { name, hull }. Spaces and openings are left out; points are thinned to every 3rd vertex of big meshes.
 */
export function footprintsFrom({ batches, coord, buildingOfStorey: bos, names = new Map(), toPlan = viewerToPlan, skipBatch = (b) => !!b.space }) {
  const I4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], M = toPlan(coord, I4), pts = new Map();
  for (const b of batches || []) {
    if (skipBatch(b) || !b.positions || !b.indices) continue;
    const bid = bos.get(b.storey);
    if (bid === undefined) continue;
    let list = pts.get(bid); if (!list) pts.set(bid, (list = new Map()));
    const P = b.positions, seen = new Set(b.indices);
    const stride = seen.size > 60000 ? 3 : 1;
    let n = 0;
    for (const v of seen) {
      if (stride > 1 && (n++ % stride)) continue;
      const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2];
      const X = M[0] * x + M[4] * y + M[8] * z + M[12], Y = M[1] * x + M[5] * y + M[9] * z + M[13];
      list.set(Math.round(X) + '|' + Math.round(Y), [Math.round(X), Math.round(Y)]);
    }
  }
  const out = new Map();
  for (const [bid, m] of pts) { const H = hull([...m.values()]); if (H.length >= 3) out.set(bid, { name: names.get(bid) || '', hull: H }); }
  return out;
}

/**
 * The buildings of the open model as plain data: [{ guid, name, storeys: [guid], hull: [[x, y]…] | null }] (hull = its outline in world mm, null while it draws nothing).
 * w = a ModelWriter, loadResult = the loaded model ({ batches }), coord = the engine's coordination matrix. Used by the New building dialog and by api.model.buildings.
 */
export function describeBuildings(w, loadResult, coord) {
  const list = buildingsOf(w), bos = buildingOfStorey(list), names = new Map(list.map((b) => [b.id, b.name]));
  const fp = loadResult && Array.isArray(loadResult.batches) && coord ? footprintsFrom({ batches: loadResult.batches, coord, buildingOfStorey: bos, names }) : new Map();
  const origin = (id) => { try { const pl = w.api.GetLine(w.mid, id, false).ObjectPlacement?.value; if (!pl) return [0, 0]; const M = w.api.GetWorldTransformMatrix(w.mid, pl); return [Math.round(M[12] * w.unitMm * 1000) / 1000, Math.round(M[13] * w.unitMm * 1000) / 1000]; } catch (e) { return [0, 0]; } };
  return list.map((b) => ({ id: b.id, guid: b.guid, name: b.name, storeys: b.storeys.map((s) => w.guidOf(s)).filter(Boolean), origin: origin(b.id), hull: fp.get(b.id)?.hull || null }));
}

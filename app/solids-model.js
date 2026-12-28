/* SPDX-License-Identifier: Apache-2.0 */
/**
 * solids-model.js — the free Solid (MW.1658): an outline drawn on any plane, extruded or turned about an axis, optionally a cut.
 * No DOM: tools/bimcraft-test/solids-test.mjs runs it in Node.
 *
 * In the IFC: one element (IfcBuildingElementProxy, or the class of its category), ObjectType "CadCraft.Solid", contained in its
 * level, its ObjectPlacement the DRAWING PLANE itself (origin on the plane, X = u, Z = the plane's normal). So the placement says
 * where it is, and whatever moves the element moves the solid. The recipe is CadCraft_Solid Recipe (JSON):
 *   { v: 1, kind: 'extrude' | 'turn', outline: [[u, v, bulge]…] (mm), d1, d2 (along +n / -n), taper (degrees, narrows away from the
 *     plane), limit: null | { guid, point [x,y,z] mm, normal [x,y,z], side 1 | -1 }, axis [u0,v0,u1,v1], angle (degrees),
 *     category, material (project material id or ''), cut }
 * Extrude untapered = IfcExtrudedAreaSolid; tapered = a face set (IFC 2x3: a faceted BREP); turn = IfcRevolvedAreaSolid.
 * A solid marked as a cut also has one hidden cutting solid record (cutters-model.js, OfSolid = its GlobalId); syncSolids keeps
 * the two in step and measures "up to a face" again, inside the same undo step: solid, then face, then cut. It runs once, so no loops.
 *
 *   readSolids(w) → [{ id, guid, name, storey, frame { o, x, y, n } (mm, world), rec, volume (m³), limitState: '' | 'gone' | 'behind' | 'flat' }]
 *   addSolid(w, spec) · changeSolid(w, guid, ch) · moveSolid(w, guid, [dx, dy, dz]) · removeSolids(w, guids)     (inside an op)
 *   measureLimit(w, s) → { state, rec }          faceAt(w, guid, point) → { point, normal } | null
 *   faceAlong(w, guid, from, dir) → { point, normal } | null        syncSolids(w) → { changed }
 */
import { ids, val, inv4, apply4, isDeleted } from './ifc-util.js';
import { round, scaleT } from './model-write.js';
import { readLevels } from './model-levels.js';
import { profileCurve, angleK } from './family-model.js';
import { readMaterials } from './project-materials.js';
import { addTrimSource } from './trim-section.js';
import { readCutters, addCutter, removeCutters, worldTris, volumeOf, addDerivedSync } from './cutters-model.js';
import { outlineRing, outlineProblem, offsetRing, maxTaper, extrudeMesh, meshVolume, axisSide, turnVolume, ringArea, MAX_TAPER } from './solids-shape.js';
import { pinGuard } from './pin-core.js';
import { t as tr } from './i18n.js';
import { solidWords } from './solids-words.js';

export const SOLID_PSET = 'CadCraft_Solid', SOLID_TYPE = 'CadCraft.Solid';
/** category → [IFC4 class, IFC 2x3 class] */
export const CATEGORIES = {
  generic: ['IFCBUILDINGELEMENTPROXY', 'IFCBUILDINGELEMENTPROXY'], furniture: ['IFCFURNITURE', 'IFCFURNISHINGELEMENT'], column: ['IFCCOLUMN', 'IFCCOLUMN'],
  beam: ['IFCBEAM', 'IFCBEAM'], member: ['IFCMEMBER', 'IFCMEMBER'], plate: ['IFCPLATE', 'IFCPLATE'], footing: ['IFCFOOTING', 'IFCFOOTING'],
};
const QTO = 'Qto_BuildingElementProxyQuantities';
const refuse = (key, fill) => { throw Object.assign(new Error(key), { key, fill }); };
const safe = (w, cls) => { try { return ids(w.api, w.mid, cls); } catch (e) { return []; } };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const crossV = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);

// ------------------------------------------------------------------------------------------------------------- recipe
/** The area (mm²) an outline encloses, arcs exactly. */
export function exactArea(outline) {
  let a = ringArea(outline.map((p) => [p[0], p[1]]));
  outline.forEach((p, i) => {
    if (!p[2]) return;
    const q = outline[(i + 1) % outline.length], c = Math.hypot(q[0] - p[0], q[1] - p[1]), b = p[2], th = 4 * Math.atan(b), r = c * (1 + b * b) / (4 * Math.abs(b));
    a += r * r * (th - Math.sin(th)) / 2;
  });
  return Math.abs(a);
}
/** A recipe made whole and checked; throws model.err.solid.* in words the app shows. */
export function cleanRecipe(spec) {
  const kind = spec.kind === 'turn' ? 'turn' : 'extrude';
  const outline = (spec.outline || []).map((p) => (p[2] ? [num(p[0], NaN), num(p[1], NaN), num(p[2])] : [num(p[0], NaN), num(p[1], NaN)]));
  const bad = outlineProblem(outline);
  if (bad) refuse(bad === 'cross' ? 'model.err.solid.cross' : 'model.err.solid.outline');
  const rec = { v: 1, kind, outline, category: CATEGORIES[spec.category] ? spec.category : 'generic', material: String(spec.material || ''), cut: !!spec.cut };
  const ring = outlineRing(outline);
  if (kind === 'extrude') {
    rec.d1 = round(num(spec.d1), 4); rec.d2 = round(num(spec.d2), 4); rec.taper = round(num(spec.taper), 4);
    if (rec.d1 < 0 || rec.d2 < 0 || rec.d1 + rec.d2 < 1) refuse('model.err.solid.depth');
    if (Math.abs(rec.taper) > MAX_TAPER) refuse('model.err.solid.taper', { max: MAX_TAPER });
    const reach = Math.max(rec.d1, rec.d2);
    if (rec.taper && !offsetRing(ring, reach * Math.tan(rec.taper * Math.PI / 180))) refuse('model.err.solid.taper', { max: maxTaper(ring, reach) });
    rec.limit = spec.limit?.guid ? { guid: String(spec.limit.guid), point: spec.limit.point.map(Number), normal: unit(spec.limit.normal.map(Number)), side: spec.limit.side < 0 ? -1 : 1 } : null;
  } else {
    rec.axis = (spec.axis || []).slice(0, 4).map((v) => num(v, NaN));
    rec.angle = round(num(spec.angle, 360), 4);
    if (!(rec.angle > 0.01 && rec.angle <= 360)) refuse('model.err.solid.angle');
    if (rec.axis.length !== 4 || !rec.axis.every(Number.isFinite) || Math.hypot(rec.axis[2] - rec.axis[0], rec.axis[3] - rec.axis[1]) < 1) refuse('model.err.solid.axis');
    if (!axisSide(ring, rec.axis)) refuse('model.err.solid.axisside');
  }
  return rec;
}
/** The volume the recipe encloses (mm³), before anything cuts it. */
export function recipeVolume(rec) {
  if (rec.kind === 'turn') return turnVolume(outlineRing(rec.outline), rec.axis, rec.angle);
  if (!rec.taper) return exactArea(rec.outline) * (rec.d1 + rec.d2);
  const m = extrudeMesh(outlineRing(rec.outline), rec.d1, rec.d2, rec.taper);
  return m ? Math.abs(meshVolume(m)) : 0;
}

// ------------------------------------------------------------------------------------------------------------- frames
/** World mm frame of a placement. */
function frameOfLp(w, lp) {
  const M = scaleT(w.api.GetWorldTransformMatrix(w.mid, lp), w.unitMm);
  const x = unit([M[0], M[1], M[2]]), n = unit([M[8], M[9], M[10]]);
  return { o: [M[12], M[13], M[14]], x, y: crossV(n, x), n };
}
export const toWorld = (F, u, v, z = 0) => [0, 1, 2].map((k) => F.o[k] + F.x[k] * u + F.y[k] * v + F.n[k] * z);
export const toLocal = (F, p) => { const d = sub(p, F.o); return [dot(d, F.x), dot(d, F.y), dot(d, F.n)]; };
const centroid = (outline) => { const r = outlineRing(outline); return [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length]; };

/** The element's frame written into its placement, in the axes of its parent placement. */
function setPlacement(w, lpId, F) {
  const lp = w.touch(lpId), old = lp.RelativePlacement?.value;
  let o = F.o, n = F.n, x = F.x;
  if (lp.PlacementRelTo?.value) {
    const Si = inv4(scaleT(w.api.GetWorldTransformMatrix(w.mid, lp.PlacementRelTo.value), w.unitMm)), O = apply4(Si, 0, 0, 0);
    const D = (v) => sub(apply4(Si, v[0], v[1], v[2]), O);
    o = apply4(Si, F.o[0], F.o[1], F.o[2]); n = D(F.n); x = D(F.x);
  }
  lp.RelativePlacement = w.H(w.axisFrame(o, unit(n), unit(x)));
  w.write(lp);
  if (old) w.dropTree(old);
}

// ------------------------------------------------------------------------------------------------------------- writing
function writeBody(w, id, rec) {
  let item, type = 'SweptSolid';
  const prof = () => w.make('IFCARBITRARYCLOSEDPROFILEDEF', 'AREA', null, w.H(profileCurve(w, rec.outline, false)));
  if (rec.kind === 'turn') {
    const [u0, v0, u1, v1] = rec.axis, L = Math.hypot(u1 - u0, v1 - v0);
    const axis = w.make('IFCAXIS1PLACEMENT', w.H(w.point3(round(w.u(u0)), round(w.u(v0)), 0)), w.H(w.dir(round((u1 - u0) / L, 12), round((v1 - v0) / L, 12), 0)));
    item = w.make('IFCREVOLVEDAREASOLID', w.H(prof()), w.H(w.axisFrame([0, 0, 0], [0, 0, 1], [1, 0, 0])), w.H(axis), round(rec.angle * Math.PI / 180 * angleK(w), 9));
  } else if (!rec.taper) {
    item = w.extrudeAt(prof(), w.axisFrame([0, 0, -rec.d2], [0, 0, 1], [1, 0, 0]), rec.d1 + rec.d2);
  } else {
    const b = w.bodyItems(extrudeMesh(outlineRing(rec.outline), rec.d1, rec.d2, rec.taper));
    item = b.items[0]; type = b.type;
  }
  const items = [item];
  w.setShape(id, [w.rep('body', 'Body', type, items)]);
  // a cut is a tool: drawn see-through, like a cutting solid's ghost
  const mat = rec.material ? readMaterials(w).find((m) => m.id === rec.material) : null;
  const hex = rec.cut ? '#d9534f' : /^#[0-9a-f]{6}$/i.test(mat?.color || '') ? mat.color : '#b8b2a6';
  const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  for (const it of items) w.styleItem(it, w.surfaceStyle((rec.cut ? 'Solid cut ' : 'Solid ') + hex, rgb, rec.cut ? 0.85 : 0));
}
function writeProps(w, id, rec) {
  w.upsertPset(id, SOLID_PSET, [['Recipe', 'IFCTEXT', JSON.stringify(rec)], ['Cut', 'IFCLABEL', rec.cut ? 'yes' : 'no']]);
  w.upsertQto(id, QTO, [['NetVolume', 'volume', recipeVolume(rec)]]);
}
function setMaterial(w, id, rec) {
  const had = w.materialRel(id);
  const name = rec.material ? readMaterials(w).find((m) => m.id === rec.material)?.name || rec.material : '';
  if (had) {
    const cur = val(w.api.GetLine(w.mid, had.def, false)?.Name);
    if (cur === name) return;
    const r = w.touch(had.rel); r.RelatedObjects = (r.RelatedObjects || []).filter((h) => h.value !== id);
    if (r.RelatedObjects.length) w.write(r); else w.dropProduct([had.rel]);
  }
  if (name) w.associateMaterial(id, w.material(name));
}
function makeElement(w, guid, name, rec, storey, F) {
  const cls = CATEGORIES[rec.category][w.v4 ? 0 : 1];
  const sl = w.api.GetLine(w.mid, storey, false);
  const lp = w.make('IFCLOCALPLACEMENT', w.H(sl.ObjectPlacement.value), w.H(w.axisFrame([0, 0, 0], [0, 0, 1], [1, 0, 0])));
  const extra = cls === 'IFCFURNISHINGELEMENT' ? [] : w.v4 ? [null] : cls === 'IFCBUILDINGELEMENTPROXY' ? [null] : cls === 'IFCFOOTING' ? [w.E('NOTDEFINED')] : [];
  const id = w.make(cls, guid, w.ownerHistory(), w.L(name), null, w.L(SOLID_TYPE), w.H(lp), null, null, ...extra);
  w.noteGuid(val(guid), id);
  w.contain(id, storey);
  setPlacement(w, lp, F);
  return id;
}
const storeyOfGuid = (w, guid) => { const l = readLevels(w).find((x) => x.guid === guid); if (!l) refuse('model.err.nolevel'); return l.id; };

/** spec: the recipe's fields + { storey (GlobalId), frame { o, x, n }, name?, guid? } */
export function addSolid(w, spec) {
  solidWords();
  const rec = cleanRecipe(spec);
  const storey = storeyOfGuid(w, spec.storey);
  const F = frameCheck(spec.frame);
  const guid = spec.guid || val(w.guid());
  const name = String(spec.name || '').trim() || tr('model.solid.name');
  const id = makeElement(w, guid, name, rec, storey, F);
  if (rec.limit) { const m = measureLimit(w, { frame: F, rec }); if (m.state) refuse('model.err.solid.face'); Object.assign(rec, m.rec); }
  writeBody(w, id, rec);
  writeProps(w, id, rec);
  setMaterial(w, id, rec);
  return { id, guid };
}
function frameCheck(f) {
  if (!f || ![f.o, f.x, f.n].every((v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite))) refuse('model.err.wp.plane');
  const n = unit(f.n), k = dot(f.x, n), x = unit(sub(f.x, n.map((v) => v * k)));
  return { o: f.o.slice(), x, y: crossV(n, x), n };
}

// ------------------------------------------------------------------------------------------------------------- reading
function elementsOfSolids(w) {
  const seen = new Set(), out = [];
  for (const [a, b] of Object.values(CATEGORIES)) for (const cls of [a, b]) for (const id of safe(w, cls)) {
    if (seen.has(id)) continue;
    seen.add(id);
    const ps = w.readPset(id, SOLID_PSET);
    if (ps?.Recipe) out.push([id, ps]);
  }
  return out;
}
export function readSolids(w, { measure = true } = {}) {
  const list = elementsOfSolids(w);
  if (!list.length) return [];
  const levels = new Map(readLevels(w).map((l) => [l.id, l]));
  return list.map(([id, ps]) => {
    let rec;
    try { rec = cleanRecipe(JSON.parse(String(ps.Recipe))); } catch (e) { return null; }
    const l = w.api.GetLine(w.mid, id, false);
    if (!l?.ObjectPlacement) return null;
    const storeyId = w.storeyOfId(id), frame = frameOfLp(w, l.ObjectPlacement.value);
    const s = { id, guid: val(l.GlobalId), name: val(l.Name) || '', storey: levels.get(storeyId)?.guid || '', level: levels.get(storeyId)?.name || '', frame, rec };
    if (measure) { const v = volumeOf(w, id); s.volume = v === null ? recipeVolume(rec) / 1e9 : v; }
    s.limitState = rec.limit ? measureLimit(w, s).state : '';
    return s;
  }).filter(Boolean);
}

// ------------------------------------------------------------------------------------------------------------- up to a face
/** The triangles of an element with their unit normals. */
function facets(w, guid) {
  const id = w.productByGuid(guid);
  if (id === null || id === undefined || isDeleted(w.api, w.mid, id)) return [];
  return worldTris(w, id).map((t) => { const n = crossV(sub(t[1], t[0]), sub(t[2], t[0])), l = Math.hypot(...n); return l > 1e-6 ? { t, n: n.map((v) => v / l) } : null; }).filter(Boolean);
}
/** Where the line p + s·d meets the triangle's plane, and whether that point is inside it. */
function lineHit({ t, n }, p, d) {
  const den = dot(n, d);
  if (Math.abs(den) < 0.05) return null;
  const s = dot(sub(t[0], p), n) / den, q = [p[0] + d[0] * s, p[1] + d[1] * s, p[2] + d[2] * s];
  for (let i = 0; i < 3; i++) if (dot(crossV(sub(t[(i + 1) % 3], t[i]), sub(q, t[i])), n) < -1e-3 * Math.hypot(...sub(t[(i + 1) % 3], t[i]))) return null;
  return { s, point: q, normal: n };
}
/** The flat face of an element under a point picked on it (3D). */
export function faceAt(w, guid, p) {
  let best = null;
  for (const f of facets(w, guid)) {
    const h = lineHit(f, p, f.n);
    if (h && (!best || Math.abs(h.s) < Math.abs(best.s))) best = h;
  }
  return best && Math.abs(best.s) < 50 ? { point: best.point, normal: best.normal } : null;
}
/** The first face of an element met going from `from` along `dir` (a pick in a flat view): the face turned towards the start. */
export function faceAlong(w, guid, from, dir, { near = true } = {}) {
  const all = facets(w, guid);
  let best = null;
  for (const f of all) {
    if (dot(f.n, dir) > -0.05) continue;
    const h = lineHit(f, from, dir);
    if (h && h.s > 0.5 && (!best || h.s < best.s)) best = h;
  }
  if (best) return { point: best.point, normal: best.normal };
  for (const f of near ? all : []) {   // the line misses the element: the nearest flat face square to it, ahead
    if (dot(f.n, dir) > -0.99) continue;
    const s = dot(sub(f.t[0], from), dir);
    if (s > 0.5 && (!best || s < best.s)) best = { s, point: [0, 1, 2].map((k) => from[k] + dir[k] * s), normal: f.n };
  }
  return best ? { point: best.point, normal: best.normal } : null;
}
/** The depth "up to the face" now. state: '' (measured), 'gone' (no element or no such flat face), 'behind' (the face is on the other
 *  side of the drawing plane), 'flat' (the face runs along the extrusion). Anything but '' keeps the last depth. */
export function measureLimit(w, s) {
  const { rec, frame: F } = s, L = rec.limit;
  if (!L) return { state: '', rec: {} };
  const N = unit(L.normal), same = facets(w, L.guid).filter((f) => dot(f.n, N) > 0.99);
  if (!same.length) return { state: 'gone', rec: {} };
  let hit = null;
  for (const f of same) { const h = lineHit(f, L.point, N); if (h && (!hit || Math.abs(h.s) < Math.abs(hit.s))) hit = h; }
  if (!hit) {   // the element was moved sideways: the nearest face turned the same way
    for (const f of same) { const sh = dot(sub(f.t[0], L.point), f.n), d = Math.hypot(...sub(f.t[0], L.point)); if (!hit || d < hit.d) hit = { d, point: L.point.map((v, k) => v + f.n[k] * sh), normal: f.n }; }
  }
  const den = dot(F.n, hit.normal);
  if (Math.abs(den) < 0.1) return { state: 'flat', rec: {} };
  const [cu, cv] = centroid(rec.outline), c = toWorld(F, cu, cv);
  const t = dot(sub(hit.point, c), hit.normal) / den;
  if (!(t * L.side > 1)) return { state: 'behind', rec: {} };
  const depth = round(Math.abs(t), 4);
  return { state: '', rec: { ...(L.side > 0 ? { d1: depth } : { d2: depth }), limit: { ...L, point: hit.point.map((v) => round(v, 3)), normal: hit.normal.map((v) => round(v, 9)) } } };
}

// ------------------------------------------------------------------------------------------------------------- changing
const bySolid = (w, guid) => { const s = readSolids(w, { measure: false }).find((x) => x.guid === guid); if (!s) refuse('model.err.gone'); return s; };
export function changeSolid(w, guid, ch = {}) {
  const s = bySolid(w, guid);
  const spec = { ...s.rec, ...ch };
  if (ch.d1 !== undefined || ch.d2 !== undefined) { if (s.rec.limit && ch[s.rec.limit.side > 0 ? 'd1' : 'd2'] !== undefined && ch.limit === undefined) spec.limit = null; }   // a typed depth replaces "up to a face"
  const rec = cleanRecipe(spec);
  const F = ch.frame ? frameCheck(ch.frame) : s.frame;
  pinGuard(w, s.id);
  if (rec.limit) { const m = measureLimit(w, { frame: F, rec }); if (m.state && ch.limit) refuse('model.err.solid.face'); Object.assign(rec, m.rec); }
  let id = s.id;
  if (rec.category !== s.rec.category) {   // another class: the same element (GlobalId) written again
    const storey = w.storeyOfId(s.id);
    w.dropProduct([s.id]);
    id = makeElement(w, guid, ch.name ?? s.name, rec, storey, F);
  } else if (ch.frame) setPlacement(w, w.api.GetLine(w.mid, id, false).ObjectPlacement.value, F);
  writeBody(w, id, rec);
  writeProps(w, id, rec);
  setMaterial(w, id, rec);
  if (ch.name !== undefined && String(ch.name).trim()) { const l = w.touch(id); l.Name = w.L(String(ch.name).trim()); w.write(l); }
  return { id, guid };
}
export function moveSolid(w, guid, by) {
  const s = bySolid(w, guid);
  return changeSolid(w, guid, { frame: { ...s.frame, o: s.frame.o.map((v, k) => v + (Number(by[k]) || 0)) } });
}
export function removeSolids(w, guids) {
  const list = readSolids(w, { measure: false }).filter((s) => guids.includes(s.guid));
  const cutters = readCutters(w).filter((c) => guids.includes(c.ofSolid)).map((c) => c.guid);
  if (cutters.length) removeCutters(w, cutters);
  for (const s of list) pinGuard(w, s.id);
  if (list.length) w.dropProduct(list.map((s) => s.id));
  return list.length;
}

// ------------------------------------------------------------------------------------------------------------- the sync
const signature = (rec) => JSON.stringify([rec.d1, rec.d2, rec.limit?.point]);
/** After every change: "up to a face" measured again, and every cut solid has its one hidden cutting solid (and no other has). */
export function syncSolids(w) {
  const R = { changed: 0 };
  const found = elementsOfSolids(w);
  const cutters = safe(w, 'IFCGROUP').length ? readCutters(w).filter((c) => c.ofSolid) : [];
  if (!found.length && !cutters.length) return R;
  const list = readSolids(w, { measure: false });
  for (const s of list) {
    if (!s.rec.limit || s.limitState) continue;
    const m = measureLimit(w, s), next = { ...s.rec, ...m.rec };
    if (m.state || signature(next) === signature(s.rec)) continue;
    let rec;
    try { rec = cleanRecipe(next); } catch (e) { continue; }   // a taper that cannot reach that far: the last depth stays
    writeBody(w, s.id, rec); writeProps(w, s.id, rec);
    s.rec = rec; R.changed++;
  }
  const byGuid = new Map(list.map((s) => [s.guid, s])), had = new Set(), drop = [];
  for (const c of cutters) { if (byGuid.get(c.ofSolid)?.rec.cut && !had.has(c.ofSolid)) had.add(c.ofSolid); else drop.push(c.guid); }
  if (drop.length) removeCutters(w, drop);
  for (const s of list) if (s.rec.cut && !had.has(s.guid) && s.storey) addCutter(w, { shape: 'solid', source: s.guid, ofSolid: s.guid, storey: s.storey, mode: 'cut', name: s.name });
  return R;
}
addDerivedSync(syncSolids);

// A solid with a material is hatched where a section cuts it, like a drawn-profile beam.
addTrimSource((w, keyBase) => {
  const names = new Map(readMaterials(w).map((m) => [m.id, m.name]));
  return readSolids(w).filter((s) => !s.rec.cut && s.rec.material).map((s) => ({ key: keyBase + s.id, guid: s.guid, kind: 'solid', material: names.get(s.rec.material) || s.rec.material }));
});

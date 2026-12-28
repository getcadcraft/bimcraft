/* SPDX-License-Identifier: Apache-2.0 */
/**
 * family-host.js — DC.123 (0.12 comparison build, lane bim): one simple way to host a family on a plane or surface. Generalises what the
 * app had (a family either stands on its level at z 0, or a door / window sits in a wall opening) with the planes the app already knows:
 * a floor's top, a roof plane, a wall face, a reference plane, the level (its work plane), the ceiling above. No DOM.
 *
 * Four modes (the one key cycles them; `nextMode`):
 *   face      follows the face under the pointer: the highest of a floor top, a roof plane, a reference plane there (a family whose
 *             category prefers the ceiling gets the ceiling above first); nothing there = the level
 *   level     the level's own plane (or the active work plane when that is a horizontal reference plane)
 *   vertical  the wall face (or upright reference plane) nearest the pointer; the family's back lies on it and it faces out
 *   free      no host: where the pointer is, at the height given
 *
 * In the file (only for a family hosted on something that can move: a floor, roof, wall or reference plane):
 *   CadCraft_FamilyHost on the element: Mode, Kind (floor | roof | wall | reference), Host (the host's GlobalId), U, V (its place across the
 *   host's own frame: along / across, in the file's units), Dz (above the host's surface, along z), DRot (turn relative to the host, degrees).
 *   CadCraft_FamilyHosts on the IfcProject: Guids = the hosted elements (comma separated), so a change finds them without scanning the model.
 *   `syncFamilyHosts(w)` runs after every change (model-ops.js `op`): a moved host takes its family with it; a host that is gone leaves the
 *   family where it stood (its host record is dropped).
 *
 *   HOST_MODES · nextMode(mode)
 *   buildScene(w, storeyId) → the surfaces of a level, in its axes (mm)      resolveHost(scene, [x, y], mode, opts) → a placement
 *   surfaceOf(scene, guid) → { kind, guid, o, ang, zAt } | null              localOf(surface, x, y, z, rot) / worldOf(surface, local)
 *   writeHost(w, id, res) · readHost(w, id) · dropHost(w, id) · syncFamilyHosts(w)
 *   rehostFamilyElements(guids, { mode, hostGuid, at: [x, y] }) → op ("Pick new host")
 */
import { op } from './model-ops.js';
import { ids, val, deleteLine } from './ifc-util.js';
import { readLevels } from './model-levels.js';
import { readWalls } from './model-walls.js';
import { readDrawnFloors } from './model-floors.js';
import { readRoofPlanes, planeZ } from './res-roofplane.js';
import { readRefPlanes, readWorkPlane, localOf } from './model-workplane.js';
import { readDerived, storeyLoops } from './model-slabs.js';
import { loopAt, ceilingLoop } from './model-rooms.js';

export const HOST_MODES = ['face', 'level', 'vertical', 'free'];
export const HOST_PSET = 'CadCraft_FamilyHost', HOSTS_PSET = 'CadCraft_FamilyHosts';
export const nextMode = (m) => HOST_MODES[(HOST_MODES.indexOf(m) + 1) % HOST_MODES.length] || HOST_MODES[0];
const D2R = Math.PI / 180, EPS = 1e-6;
const hooks = { patch: null };
/** family-ops.js hands over its writer patch (it finds any family element by GlobalId); host-sync runs without it until then. */
export function setWriterPatch(fn) { hooks.patch = fn; }

// ------------------------------------------------------------------------------------------------------------- geometry
function inPoly(poly, p) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
/** Where a floor, roof or ceiling's own frame starts: the corner of its bounding box (south-west). A floor made over the walls grows when a wall moves; what stands near that corner stays put. */
const centroid = (poly) => [Math.min(...poly.map((q) => q[0])), Math.min(...poly.map((q) => q[1]))];
function nearOnSeg(a, b, p) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy, k = L2 > EPS ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)) : 0;
  const q = [a[0] + k * dx, a[1] + k * dy];
  return { q, k, d: Math.hypot(p[0] - q[0], p[1] - q[1]), L: Math.sqrt(L2) };
}
const round3 = (v) => Math.round(v * 1000) / 1000;

// ------------------------------------------------------------------------------------------------------------- the scene
/** The surfaces a family can be hosted on, in the level's own axes (mm): floors (their tops), roof planes, walls, reference planes, the level, the ceiling. */
export function buildScene(w, storeyId, { need = null } = {}) {
  const levels = readLevels(w), lv = levels.find((l) => l.id === storeyId) || levels[0] || { id: storeyId, guid: '', elevation: 0, height: 2438.4 };
  const elev = lv.elevation, scene = { storey: lv.guid, level: { guid: lv.guid, z: 0, height: lv.height }, floors: [], roofs: [], walls: [], refs: [], above: [], workZ: null };
  const L = localOf(w, lv.id);
  for (const f of readDrawnFloors(w, lv.id)) if (f.points.length >= 3) scene.floors.push({ guid: f.guid, poly: f.points, top: f.offset });
  // the floors and ceilings made over the walls (Floor and Ceiling tools): the loop that holds their seed is their outline. `need` (the guids a sync looks for) skips the work when none of them is one of these.
  scene.ceilings = [];
  try {
    const D = readDerived(w), mine = { floors: D.floors.filter((f) => f.storey === lv.id), ceilings: D.ceilings.filter((c) => c.storey === lv.id) };
    if ((mine.floors.length || mine.ceilings.length) && (!need || [...mine.floors, ...mine.ceilings].some((x) => need.has(x.guid)))) {
      const SL = storeyLoops(w, lv.id);
      for (const f of mine.floors) { const l = loopAt(f.mode === 'building' ? SL.outlines : SL.rooms, f.seed); if (l && l.poly.length >= 3) scene.floors.push({ guid: f.guid, poly: l.poly, top: f.offset }); }
      for (const c of mine.ceilings) { const l = ceilingLoop(c, SL); if (l && l.poly.length >= 3) scene.ceilings.push({ guid: c.guid, poly: l.poly, z: c.height }); }
    }
  } catch (e) { /* no walls to read loops from */ }
  const up = levels[levels.indexOf(lv) + 1];
  if (up) for (const f of readDrawnFloors(w, up.id)) if (f.points.length >= 3) scene.above.push({ guid: f.guid, poly: f.points, under: up.elevation - elev + f.offset - f.thickness });
  for (const rp of readRoofPlanes(w)) {
    if (rp.points.length < 3 || !Number.isFinite(rp.pitch)) continue;
    const lvl = levels.find((l) => l.guid === rp.level) || lv, shift = lvl.elevation - elev;
    scene.roofs.push({ guid: rp.guid, poly: rp.points, rp, zAt: (p) => planeZ(rp, p) + shift });
  }
  for (const x of readWalls(w, lv.id)) scene.walls.push({ guid: x.guid, a: x.a, b: x.b, t: x.t, z0: x.z, z1: x.z + (x.height || 0) });
  for (const r of readRefPlanes(w)) {
    const o = L.P(r.frame.o), xv = L.D(r.frame.x), n = L.D(r.frame.n), upright = Math.abs(n[2]) < 1e-3, flat = Math.abs(Math.abs(n[2]) - 1) < 1e-6;
    if (upright) scene.refs.push({ guid: r.guid, vertical: true, a: [o[0], o[1]], b: [o[0] + xv[0] * r.length, o[1] + xv[1] * r.length], t: 0, z0: o[2] + r.base, z1: o[2] + r.base + r.height });
    else if (flat) {
      const yv = L.D(r.frame.y), c = (u, v) => [o[0] + xv[0] * u + yv[0] * v, o[1] + xv[1] * u + yv[1] * v];
      scene.refs.push({ guid: r.guid, vertical: false, poly: [c(0, r.base), c(r.length, r.base), c(r.length, r.base + r.height), c(0, r.base + r.height)], z: o[2] });
    }
  }
  try {
    const wp = readWorkPlane(w);
    if (wp && wp.kind === 'reference' && wp.frame && Math.abs(Math.abs(wp.frame.n[2]) - 1) < 1e-6) scene.workZ = L.P(wp.frame.o)[2];
  } catch (e) { /* no work plane */ }
  return scene;
}

/** A host's own frame: where its coordinates start (plan point `o`, turn `ang` in degrees) and the height of its surface at a plan point. */
export function surfaceOf(scene, guid) {
  const f = scene.floors.find((x) => x.guid === guid);
  if (f) return { kind: 'floor', guid, o: centroid(f.poly), ang: 0, zAt: () => f.top };
  const r = scene.roofs.find((x) => x.guid === guid);
  if (r) return { kind: 'roof', guid, o: centroid(r.poly), ang: 0, zAt: r.zAt };
  const cl = (scene.ceilings || []).find((x) => x.guid === guid);
  if (cl) return { kind: 'ceiling', guid, o: centroid(cl.poly), ang: 0, zAt: () => cl.z };
  const wl = scene.walls.find((x) => x.guid === guid);
  if (wl) return { kind: 'wall', guid, o: wl.a, ang: Math.atan2(wl.b[1] - wl.a[1], wl.b[0] - wl.a[0]) / D2R, zAt: () => wl.z0, wall: wl };
  const rf = scene.refs.find((x) => x.guid === guid);
  if (rf) return rf.vertical ? { kind: 'reference', guid, o: rf.a, ang: Math.atan2(rf.b[1] - rf.a[1], rf.b[0] - rf.a[0]) / D2R, zAt: () => rf.z0, wall: rf } : { kind: 'reference', guid, o: centroid(rf.poly), ang: 0, zAt: () => rf.z };
  return null;
}
/** A point (plan x, y, height z, turn rot) in a surface's own terms: { u, v (across its frame), dz (above its surface), drot }. */
export function localOf_(S, x, y, z, rot) {
  const a = S.ang * D2R, c = Math.cos(a), s = Math.sin(a), dx = x - S.o[0], dy = y - S.o[1];
  return { u: dx * c + dy * s, v: -dx * s + dy * c, dz: z - S.zAt([x, y]), drot: rot - S.ang };
}
export { localOf_ as hostLocal };
/** The other way: where a surface's local place is now → { x, y, z, rot }. */
export function worldOf(S, { u, v, dz, drot }) {
  const a = S.ang * D2R, c = Math.cos(a), s = Math.sin(a), x = S.o[0] + u * c - v * s, y = S.o[1] + u * s + v * c;
  return { x, y, z: S.zAt([x, y]) + dz, rot: S.ang + drot };
}

// ------------------------------------------------------------------------------------------------------------- resolving
/**
 * Where a family goes for the pointer at `p` in `mode`.
 * opts: { hostGuid (only this host: "Pick new host"), prefer ('ceiling'), height (mm, a vertical or free family's height), rot (the turn the family
 *         keeps when the host does not give one), tol (mm, how near a wall face must be: default 600) }
 * → { mode, kind (floor | roof | wall | reference | ceiling | level | free), hostGuid, x, y, z, rot, local, label }
 */
export function resolveHost(scene, p, mode = 'level', opts = {}) {
  const keep = Number.isFinite(opts.rot) ? opts.rot : 0, only = opts.hostGuid || null, h = Number.isFinite(opts.height) ? opts.height : 0;
  const out = (kind, guid, x, y, z, rot, S, label) => {
    const r = { mode, kind, hostGuid: guid || '', x, y, z, rot, label };
    if (S) r.local = localOf_(S, x, y, z, rot);
    return r;
  };
  const level = () => out('level', scene.level.guid, p[0], p[1], mode === 'level' && scene.workZ !== null ? scene.workZ : 0, keep, null, 'level');
  if (mode === 'free') return out('free', '', p[0], p[1], h, keep, null, 'free');
  if (mode === 'level') return level();
  if (mode === 'vertical') {
    const tol = Number.isFinite(opts.tol) ? opts.tol : 600;
    let best = null;
    for (const wl of [...scene.walls, ...scene.refs.filter((r) => r.vertical)]) {
      if (only && wl.guid !== only) continue;
      const n = nearOnSeg(wl.a, wl.b, p);
      if (n.d > Math.max(tol, wl.t) && !only) continue;
      if (!best || n.d < best.n.d) best = { wl, n };
    }
    if (!best) return mode === 'vertical' && opts.fallback === 'free' ? out('free', '', p[0], p[1], h, keep, null, 'free') : { ...level(), mode, label: 'nohost' };
    const { wl, n } = best, ax = (wl.b[0] - wl.a[0]) / (n.L || 1), ay = (wl.b[1] - wl.a[1]) / (n.L || 1);
    const side = ax * (p[1] - wl.a[1]) - ay * (p[0] - wl.a[0]) >= 0 ? 1 : -1, nx = -ay * side, ny = ax * side;
    const x = n.q[0] + nx * wl.t / 2, y = n.q[1] + ny * wl.t / 2, z = Math.min(Math.max(wl.z0 + h, wl.z0), wl.z1 > wl.z0 ? wl.z1 : wl.z0 + h);
    const rot = Math.atan2(ny, nx) / D2R - 90 + keep;   // the family's +y (its front) points out of the face (a turn of `keep` is added: R turns it)
    return out('wall', wl.guid, x, y, z, rot, surfaceOf(scene, wl.guid), 'wall');
  }
  // face
  const cands = [];
  if (opts.prefer === 'ceiling') {
    const real = (scene.ceilings || []).filter((c) => (!only || c.guid === only) && inPoly(c.poly, p)).sort((a, b) => a.z - b.z)[0];
    if (real) return out('ceiling', real.guid, p[0], p[1], real.z, keep, surfaceOf(scene, real.guid), 'ceiling');   // a drawn ceiling: the family hangs on it and follows it
    const under = scene.above.filter((f) => (!only || f.guid === only) && inPoly(f.poly, p)).map((f) => f.under);
    const cz = Math.min(scene.level.height, ...under);
    if (!only || only === scene.level.guid) return out('ceiling', under.length ? scene.above.find((f) => f.under === cz && inPoly(f.poly, p))?.guid || scene.level.guid : scene.level.guid, p[0], p[1], cz, keep, null, 'ceiling');
  }
  for (const f of scene.floors) if ((!only || f.guid === only) && inPoly(f.poly, p)) cands.push({ z: f.top, guid: f.guid });
  for (const r of scene.roofs) if ((!only || r.guid === only) && inPoly(r.poly, p)) cands.push({ z: r.zAt(p), guid: r.guid });
  for (const r of scene.refs) if (!r.vertical && (!only || r.guid === only) && inPoly(r.poly, p)) cands.push({ z: r.z, guid: r.guid });
  if (!cands.length) return { ...level(), mode };
  cands.sort((a, b) => b.z - a.z);
  const c = cands[0], S = surfaceOf(scene, c.guid);
  return out(S.kind, c.guid, p[0], p[1], c.z, keep, S, S.kind);
}

// ------------------------------------------------------------------------------------------------------------- the file
const hostsOf = (w) => {
  const pid = ids(w.api, w.mid, 'IFCPROJECT')[0];
  const ps = pid ? w.readPset(pid, HOSTS_PSET) : null;
  return { pid, list: String(ps?.Guids || '').split(',').filter(Boolean) };
};
function setHosts(w, pid, list) { if (pid) w.upsertPset(pid, HOSTS_PSET, [['Guids', 'IFCTEXT', list.join(',')]]); }

/** Record a placement result on an element when its host can move (floor, roof, wall, reference plane). */
export function writeHost(w, id, res) {
  const g = val(w.api.GetLine(w.mid, id, false).GlobalId);
  if (!res?.local || !res.hostGuid || !['floor', 'roof', 'wall', 'reference', 'ceiling'].includes(res.kind)) { dropHost(w, id); return false; }
  const u = (mm) => round3(w.u(mm)), l = res.local;
  w.upsertPset(id, HOST_PSET, [['Mode', 'IFCLABEL', res.mode], ['Kind', 'IFCLABEL', res.kind], ['Host', 'IFCIDENTIFIER', res.hostGuid], ['U', 'IFCLENGTHMEASURE', u(l.u)], ['V', 'IFCLENGTHMEASURE', u(l.v)],
    ['Dz', 'IFCLENGTHMEASURE', u(l.dz)], ['DRot', 'IFCPLANEANGLEMEASURE', round3(l.drot)]]);
  const { pid, list } = hostsOf(w);
  if (!list.includes(g)) setHosts(w, pid, [...list, g]);
  return true;
}
export function readHost(w, id) {
  const ps = w.readPset(id, HOST_PSET);
  if (!ps) return null;
  const mm = (v) => (Number(v) || 0) * w.unitMm;
  return { mode: String(ps.Mode || 'face'), kind: String(ps.Kind || ''), hostGuid: String(ps.Host || ''), local: { u: mm(ps.U), v: mm(ps.V), dz: mm(ps.Dz), drot: Number(ps.DRot) || 0 } };
}
export function dropHost(w, id) {
  const g = val(w.api.GetLine(w.mid, id, false)?.GlobalId);
  for (const d of w.defs(id)) {
    const ps = w.api.GetLine(w.mid, d.def, false);
    if (val(ps?.Name) === HOST_PSET) { w.touch(d.rel); deleteLine(w.api, w.mid, d.rel); w.dropTree(d.def); w._defs = null; }
  }
  const { pid, list } = hostsOf(w);
  if (list.includes(g)) setHosts(w, pid, list.filter((x) => x !== g));
}

/** Where an element stands now, in its level's axes: { x, y, z, rot } or null. */
function standing(w, id) {
  const l = w.api.GetLine(w.mid, id, false), st = w.storeyOf().get(id);
  const stl = st ? w.api.GetLine(w.mid, st, false) : null;
  if (!l?.ObjectPlacement || !stl?.ObjectPlacement) return null;
  const M = w.relMatrix(stl.ObjectPlacement.value, l.ObjectPlacement.value);
  return { storey: st, x: M[12], y: M[13], z: M[14], rot: Math.atan2(M[1], M[0]) / D2R, lp: l.ObjectPlacement.value };
}
const turnDiff = (a, b) => Math.abs(((a - b + 540) % 360) - 180);

/** After every change: hosted families follow their hosts. A host that is gone: the family stays where it is and the record is dropped. */
export function syncFamilyHosts(w) {
  try {
    const { list } = hostsOf(w);
    if (!list.length) return [];
    if (hooks.patch) hooks.patch(w);
    const scenes = new Map(), moved = [], need = new Set();
    for (const g of list) { const id = w.byGuidAny ? w.byGuidAny(g) : w.byGuid(g), r = id ? readHost(w, id) : null; if (r) need.add(r.hostGuid); }
    for (const g of list) {
      const id = w.byGuidAny ? w.byGuidAny(g) : w.byGuid(g);
      if (!id || !w.api.GetLine(w.mid, id, false)) { const { pid, list: cur } = hostsOf(w); setHosts(w, pid, cur.filter((x) => x !== g)); continue; }
      const rec = readHost(w, id), now = standing(w, id);
      if (!rec || !now) continue;
      if (!scenes.has(now.storey)) scenes.set(now.storey, buildScene(w, now.storey, { need }));
      const S = surfaceOf(scenes.get(now.storey), rec.hostGuid);
      if (!S) { if (!(w.byGuidAny ? w.byGuidAny(rec.hostGuid) : w.byGuid(rec.hostGuid))) dropHost(w, id); continue; }   // the host is gone: the record goes; just not readable this moment: the record stays
      const to = worldOf(S, rec.local);
      if (Math.hypot(to.x - now.x, to.y - now.y) < 0.01 && Math.abs(to.z - now.z) < 0.01 && turnDiff(to.rot, now.rot) < 0.001) continue;
      w.movePlacement(now.lp, to.x, to.y, to.z, to.rot);
      moved.push(id);
    }
    return moved;
  } catch (e) { console.error('family hosts', e); return []; }
}

/** MW.1647: after a person moved or turned a hosted element: its place on the same host is recorded again, so it stays there
 *  (and follows the host from there). Call once every moved element stands where it should. */
export function keepHost(w, id) {
  const rec = readHost(w, id);
  if (!rec || !rec.hostGuid) return false;
  const now = standing(w, id);
  if (!now) return false;
  const S = surfaceOf(buildScene(w, now.storey, { need: new Set([rec.hostGuid]) }), rec.hostGuid);
  if (!S) return false;
  return writeHost(w, id, { mode: rec.mode, kind: rec.kind, hostGuid: rec.hostGuid, local: localOf_(S, now.x, now.y, now.z, now.rot) });
}

/** "Pick new host": the family elements go onto the host under `at` (or the given host), in `mode`; the host record follows. One undo step. */
export function rehostFamilyElements(guids, { mode = 'face', hostGuid = '', at = null, height = null, prefer = null } = {}) {
  return op((w) => {
    if (hooks.patch) hooks.patch(w);
    const out = [];
    for (const g of guids) {
      const id = w.byGuidAny ? w.byGuidAny(g) : w.byGuid(g), now = id ? standing(w, id) : null;
      if (!now) continue;
      const scene = buildScene(w, now.storey), p = at || [now.x, now.y];
      const res = resolveHost(scene, p, mode, { hostGuid: hostGuid || null, prefer, height: height ?? (mode === 'vertical' ? 1200 : now.z), rot: mode === 'vertical' ? 0 : now.rot, fallback: 'free' });
      w.movePlacement(now.lp, res.x, res.y, res.z, res.rot);
      writeHost(w, id, res);
      out.push(id);
    }
    return { id: out[0] ?? null, ids: out };
  });
}

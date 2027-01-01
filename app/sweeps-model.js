/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sweeps-model.js — MW.374: profiles and swept trims in the IFC file. No DOM: bin/test-bimcraft.mjs --sweeps (tools/bimcraft-test/sweeps-test.mjs).
 * Plan millimetres in the storey's axes. The maths is sweeps.js, the profile is profiles.js.
 *
 * Profiles: IfcProject property set CadCraft_Profiles: Format 'cadcraft-profiles 1', Profiles (IfcText: the list as JSON). Our five starting
 * profiles are always offered and are not written until one is changed (a changed copy keeps the id and takes the place of the starter).
 *
 * A sweep is ONE IfcCovering (.SKIRTINGBOARD. at a wall foot, else .MOLDING.; IFC2X3 files: .NOTDEFINED.) contained in its level; body = the closed
 * mesh (IfcTriangulatedFaceSet; IfcFacetedBrep in an IFC2X3 file), CadCraft_Sweep: Mode ('walls' | 'room' | 'path' | 'floor' | 'roof'), Where
 * ('foot' | 'top' | 'bottom' | 'eave' | 'rake'), Hosts (walls: "guid:L;guid:R", the side of the wall's own a→b; room: the space's GlobalId; floor,
 * roof: that GlobalId), Points (a path, "x,y,z;…" in the file's unit), Closed, Stop (stop at doors), Up, Out, Flip, Material, Profile (the
 * profile as JSON, kept so the file stands alone), ProfileId, State ('ok' | 'lost'), ShapeKey. Quantities in CadCraft_SweepQuantities (Length, Volume).
 * syncSweeps(w) runs after every change (spaces-sync.js), inside the change's own undo step: the sweep follows its hosts (a wall moved, higher,
 * a door added); a host that is gone leaves the sweep where it was and marks it State 'lost'.
 *
 *   readProfiles(w) → own · allProfiles(w) → starters + own · saveProfilesOp(list) → op (refuses an unclosed / crossing one, or a delete of one in use)
 *   readSweeps(w, storey?) → [{ id, guid, storey, mode, where, hosts, ... }] · sweepRuns(w, rec, ctx?) → { pieces, band, lost, level }
 *   addSweep(spec) → op · changeSweep(guid, changes) → op · deleteSweep(guid) → op · syncSweeps(w) → n written
 *   sweepRows(w) → [{ profile, material, length, count, ids }] lengths per profile and material (the schedule)
 */
import { roofOutline } from './roof-outline.js';   // MW.1654
import { op } from './model-ops.js';
import { readWalls } from './model-walls.js';
import { readOpenings } from './model-openings.js';
import { readLevels } from './model-levels.js';
import { storeyLoops, readDerived } from './model-slabs.js';
import { readDrawnFloors } from './model-floors.js';
import { loopAt } from './model-rooms.js';
import { sideHosts } from './room-finish-walls.js';
import { edgeKinds, roofGeometry, ROOF_DEFAULTS } from './res-roof.js';
import { cleanProfile, cleanProfiles, validateProfile, startingProfiles, profileBounds, PROFILES_FORMAT } from './profiles.js';
import { wallFace, chainSegments, loopRun, gapsFor, cutRun, sweepMesh, runLength } from './sweeps.js';
import { ModelWriter, round } from './model-write.js';
import { ids, val } from './ifc-util.js';
import { syncProfileRoofs } from './model-slabs.js';   // MW.1054
import { readBeams, syncBeams } from './model-beams.js';   // MW.624
import { readColumns, syncColumns } from './model-columns.js';
import { readRailings, syncRailings } from './res-railing.js';
import { t as tr } from './i18n.js';
import { COVE_IDS, cleanStrip, stripColor, stripLamps } from './coves-shape.js';   // MW.878: a ceiling cove and its light strip

export const SWEEP_PSET = 'CadCraft_Sweep', PROFILES_PSET = 'CadCraft_Profiles', SWEEP_QTO = 'CadCraft_SweepQuantities', STRIP_PSET = 'CadCraft_Strip';
const refuse = (key, fill) => { throw Object.assign(new Error(key), { key, ...(fill ? { fill } : {}) }); };
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36) + s.length.toString(36); };
const bool = (v) => v === true || /^(\.?T\.?|true)$/i.test(String(v ?? ''));
const projectOf = (w) => { try { return ids(w.api, w.mid, 'IFCPROJECT')[0] ?? null; } catch (e) { return null; } };
export const MODES = ['walls', 'room', 'path', 'floor', 'roof'];

// ---- profiles
export function readProfiles(w) {
  const p = w ? projectOf(w) : null;
  if (!p) return [];
  let ps = null;
  try { ps = w.readPset(p, PROFILES_PSET); } catch (e) { ps = null; }
  if (!ps || typeof ps.Profiles !== 'string') return [];
  try { return cleanProfiles(JSON.parse(ps.Profiles)).doc.profiles; } catch (e) { return []; }
}
export function allProfiles(w) {
  const own = readProfiles(w), have = new Set(own.map((p) => p.id));
  return [...startingProfiles().filter((p) => !have.has(p.id)).map((p) => ({ ...p, builtin: true })), ...own];
}
const usedIds = (w) => new Set([...readSweeps(w).map((s) => s.profileId), ...memberUsers(w).map((m) => m.profileId)]);
const nameOf = (w, id) => { try { return val(w.api.GetLine(w.mid, id, false).Name) || ''; } catch (e) { return ''; } };
/** MW.624: the elements that use one profile, by name: ["Beam B1", …] (a sweep by its name, a member by its IFC name, else its kind). */
export function usersOf(w, profileId) {
  const out = [];
  try { for (const s of readSweeps(w)) if (s.profileId === profileId) out.push(tr('sweep.used.sweep', { name: s.profile?.name || s.profileId })); } catch (e) { /* none */ }
  for (const m of memberUsers(w)) out.push(m.name || tr('sweep.used.' + m.kind));
  return out;
}
/** MW.624: beams and columns whose section is a drawn profile: [{ kind, guid, profileId }]. */
export function memberUsers(w) {
  const out = [];
  try { for (const b of readBeams(w)) if (b.shape === 'profile' && b.profileId) out.push({ kind: 'beam', guid: b.guid, profileId: b.profileId, name: nameOf(w, b.id) }); } catch (e) { /* none */ }
  try { for (const c of readColumns(w)) if (c.shape === 'profile' && c.profileId) out.push({ kind: 'column', guid: c.guid, profileId: c.profileId, name: nameOf(w, c.id) }); } catch (e) { /* none */ }
  try { for (const r of readRailings(w)) if (r.profileId) out.push({ kind: 'railing', guid: r.guid, profileId: r.profileId, name: nameOf(w, r.id) }); } catch (e) { /* none */ }
  return out;
}

/** Keep the profiles in the file (own ones; a starter is kept only once it is changed). A wrong profile is refused; a profile that sweeps use cannot go. */
export function saveProfilesOp(list) {
  const r = cleanProfiles({ profiles: list });
  if (r.errors.length) refuse('sweep.err.' + r.errors[0].code, { name: r.errors[0].name || '' });
  const starters = new Map(startingProfiles().map((p) => [p.id, JSON.stringify(p)]));
  const keep = r.doc.profiles.filter((p) => !(starters.has(p.id) && starters.get(p.id) === JSON.stringify(cleanProfile(p))));
  return op((w) => {
    const pr = projectOf(w);
    if (!pr) refuse('sweep.err.noproject');
    const now = new Set([...keep.map((p) => p.id), ...startingProfiles().map((p) => p.id), ...COVE_IDS]);
    for (const id of usedIds(w)) if (id && !now.has(id)) refuse('sweep.err.usedby', { names: usersOf(w, id).join(', ') });
    w.upsertPset(pr, PROFILES_PSET, [['Profiles', 'IFCTEXT', JSON.stringify({ format: PROFILES_FORMAT, version: 1, profiles: keep })], ['Format', 'IFCLABEL', PROFILES_FORMAT + ' 1']]);
    // a sweep that uses a profile changed here is built again from it
    syncSweeps(w);
    syncBeams(w); syncColumns(w, null); syncRailings(w); syncProfileRoofs(w);   // MW.1054: roofs from a profile follow it too; MW.624: beams, columns and rails whose section is a changed profile follow it
    return { id: pr, ids: [pr] };
  });
}

// ---- MW.624: Show trims, a plan view's own setting (on unless the file says off), kept per view key in the project
export const TRIMS_VIEW_PSET = 'CadCraft_ViewTrims';
export function trimsShown(w, key) {
  try { const p = projectOf(w); return !(p && key && w.readPset(p, TRIMS_VIEW_PSET)?.[key] === 'off'); } catch (e) { return true; }
}
export function setTrimsShown(key, on) {
  return op((w) => {
    const pr = projectOf(w);
    if (!pr || !key) refuse('model.err.pens.view');
    w.upsertPset(pr, TRIMS_VIEW_PSET, [[key, 'IFCLABEL', on ? 'on' : 'off']]);
    return { id: pr, ids: [] };
  });
}

// ---- reading sweeps
const ptsText = (w, pts) => pts.map((p) => [p[0], p[1], p[2] || 0].map((v) => round(w.u(v), 4)).join(',')).join(';');
const ptsFrom = (w, text) => String(text || '').split(';').filter(Boolean).map((r) => r.split(',').map(Number).map((v) => v * w.unitMm)).filter((p) => p.length >= 2 && p.every(Number.isFinite));
const hostsText = (hosts) => hosts.map((h) => h.guid + ':' + (h.side === 'R' ? 'R' : 'L')).join(';');
const hostsFrom = (text) => String(text || '').split(';').filter(Boolean).map((x) => { const [guid, side] = x.split(':'); return { guid, side: side === 'R' ? 'R' : 'L' }; });

const stripFrom = (text) => { try { return cleanStrip(JSON.parse(String(text || '{}'))); } catch (e) { return cleanStrip({}); } };
export function readSweeps(w, storey = null) {
  let list = [];
  try { list = ids(w.api, w.mid, 'IFCCOVERING'); } catch (e) { return []; }
  const out = [];
  let so = null;
  for (const id of list) {
    const ps = w.readPset(id, SWEEP_PSET);
    if (!ps?.Mode) continue;
    so ||= w.storeyOf();
    const st = so.get(id) ?? null;
    if (storey !== null && st !== storey) continue;
    let profile = null;
    try { profile = cleanProfile(JSON.parse(String(ps.Profile || ''))); } catch (e) { profile = null; }
    const mm = (k) => (Number(ps[k]) || 0) * w.unitMm;
    const mode = MODES.includes(ps.Mode) ? ps.Mode : 'path';
    out.push({
      id, guid: val(w.api.GetLine(w.mid, id, false).GlobalId), storey: st, mode, where: String(ps.Where || ''), host: String(ps.Hosts || ''),
      hosts: mode === 'walls' ? hostsFrom(ps.Hosts) : [], points: ptsFrom(w, ps.Points), closed: bool(ps.Closed), stop: bool(ps.Stop),
      up: mm('Up'), out: mm('Out'), flip: bool(ps.Flip), material: String(ps.Material || ''), profile, profileId: String(ps.ProfileId || profile?.id || ''),
      state: ps.State === 'lost' ? 'lost' : 'ok', key: String(ps.ShapeKey || ''), length: mm('Length'),
      role: ps.Role === 'cove' || ps.Role === 'strip' ? ps.Role : '', strip: ps.Role === 'strip' ? stripFrom(ps.Strip) : null, group: String(ps.Group || ''),   // MW.878
    });
  }
  return out;
}

// ---- the hosts as runs
function context(w) {
  const c = { w };
  const walls = readWalls(w);
  return Object.assign(c, { walls, _open: null, _lv: null, _D: null, _L: new Map(), _F: null,
    openings() { return (this._open ||= readOpenings(w, null, walls)); },
    levels() { return (this._lv ||= readLevels(w)); },
    derived() { return (this._D ||= readDerived(w)); },
    loops(st) { if (!this._L.has(st)) this._L.set(st, storeyLoops(w, st)); return this._L.get(st); },
    floors() { return (this._F ||= readDrawnFloors(w)); } });
}
const hmax = (p) => { const b = profileBounds(p); return { y0: b.y0, y1: b.y1 }; };

/**
 * The pieces a sweep runs in (plan points with z, in its level's axes), the height band it fills (for door gaps) and whether a host is lost.
 * rec: { mode, where, hosts, host, points, closed, stop, up, flip, profile, storey }.
 */
export function sweepRuns(w, rec, ctx = null) {
  const C = ctx || context(w), P = rec.profile, hb = hmax(P), ins = P.insert?.[1] || 0;
  const bandOf = (z) => [z + (rec.up || 0) + hb.y0 - ins, z + (rec.up || 0) + hb.y1 - ins];
  const done = (runs, z, extra = {}) => {
    const band = bandOf(z);
    let pieces = [];
    for (const r of runs) {
      const gaps = rec.stop && extra.gaps ? extra.gaps(band, r) : [];
      pieces.push(...cutRun({ pts: r.pts.map((q) => [q[0], q[1], q[2] ?? z]), closed: r.closed }, gaps));
    }
    return { pieces, band, lost: false, level: extra.level ?? rec.storey };
  };
  const lost = { pieces: [], band: [0, 0], lost: true, level: rec.storey };
  if (rec.mode === 'walls') {
    const segs = [], used = [];
    for (const h of rec.hosts) {
      const wl = C.walls.find((x) => x.guid === h.guid);
      if (!wl) return lost;
      used.push({ wl, side: h.side });
      segs.push(...wallFace(wl, h.side));
    }
    if (!segs.length) return lost;
    const top = rec.where === 'top';
    const z = top ? Math.max(...used.map((u) => u.wl.baseOffset + u.wl.height)) : Math.min(...used.map((u) => u.wl.baseOffset));
    const runs = chainSegments(segs).map((r) => ({ pts: r.pts, closed: r.closed }));
    const sideOf = new Map(used.map((u) => [u.wl.guid, u.side]));
    return done(runs, z, { level: used[0].wl.storey, gaps: (band) => gapsFor(C.walls, C.openings(), { z0: band[0], z1: band[1], faceOf: (g) => sideOf.get(g) || null, hosts: new Set(sideOf.keys()) }) });
  }
  if (rec.mode === 'room') {
    const sp = C.derived().spaces.find((s) => s.guid === rec.host);
    if (!sp) return lost;
    const L = C.loops(sp.storey), lp = loopAt(L.rooms, sp.seed);
    if (!lp) return lost;
    const poly = lp.poly, hosts = sideHosts(poly, L.walls);
    const hw = [...new Set(hosts.flat())].map((g) => L.walls.find((x) => x.guid === g)).filter(Boolean);
    if (!hw.length) return lost;
    const top = rec.where === 'top';
    const z = top ? Math.max(...hw.map((x) => x.baseOffset + x.height)) : Math.min(...hw.map((x) => x.baseOffset));
    const run = loopRun(poly, z);
    const cx = poly.reduce((s, q) => s + q[0], 0) / poly.length, cy = poly.reduce((s, q) => s + q[1], 0) / poly.length;
    const faceOf = (g) => { const x = L.walls.find((q) => q.guid === g); if (!x) return null; return ((x.b[0] - x.a[0]) * (cy - x.a[1]) - (x.b[1] - x.a[1]) * (cx - x.a[0])) >= 0 ? 'L' : 'R'; };
    return done([run], z, { level: sp.storey, gaps: (band) => gapsFor(L.walls, C.openings(), { z0: band[0], z1: band[1], faceOf, hosts: new Set(hw.map((x) => x.guid)) }) });
  }
  if (rec.mode === 'path') {
    if (rec.points.length < 2) return lost;
    const z0 = rec.points[0][2] || 0;
    return done([{ pts: rec.points.map((q) => [q[0], q[1], q[2] || 0]), closed: rec.closed }], z0);
  }
  if (rec.mode === 'floor') {
    const f = C.floors().find((x) => x.guid === rec.host);
    if (!f) return lost;
    const ring = f.points.slice();
    const a = ring.reduce((s, q, i) => s + (q[0] * ring[(i + 1) % ring.length][1] - ring[(i + 1) % ring.length][0] * q[1]), 0);
    if (a > 0) ring.reverse();   // clockwise, so the outside of the floor is on the left
    const z = rec.where === 'bottom' ? f.offset - f.thickness : f.offset;
    return done([{ pts: ring.map((q) => [q[0], q[1], z]), closed: true }], z, { level: f.storey });
  }
  if (rec.mode === 'roof') {
    const r = C.derived().roofs.find((x) => x.guid === rec.host);
    if (!r) return lost;
    const levels = C.levels(), wallsLv = levels.find((l) => l.guid === r.walls), mine = levels.find((l) => l.id === r.storey);
    if (!wallsLv) return lost;
    const L = C.loops(wallsLv.id), outline = roofOutline(r, L);
    if (!outline) return lost;
    const top = L.walls.reduce((m, x) => Math.max(m, x.baseOffset + x.height), 0) || wallsLv.height;
    const plan = roofGeometry(outline.poly, edgeKinds(outline.poly, L.walls, r), { thickness: r.thickness, plate: Number.isFinite(r.plate) && r.plate > 0 ? r.plate : top, fascia: Number.isFinite(r.fascia) ? r.fascia : ROOF_DEFAULTS.fascia, fasciaT: ROOF_DEFAULTS.fasciaT, soffit: r.soffit !== false });
    if (plan.error) return lost;
    const dz = wallsLv.elevation - (mine?.elevation ?? wallsLv.elevation);
    const want = rec.where === 'rake' ? 'rake' : 'eave';
    const segs = [];
    for (const f of plan.fascia || []) {
      if (f.kind !== want) continue;
      const mid = [(f.a[0] + f.b[0]) / 2, (f.a[1] + f.b[1]) / 2];
      // the trim stands outside the eave line: put the edge so the outside is on its left
      const out = f.n || [0, 0];
      const d = [f.b[0] - f.a[0], f.b[1] - f.a[1]], leftOut = (-d[1] * out[0] + d[0] * out[1]) > 0;
      void mid;
      const [p, q] = leftOut ? [f.a, f.b] : [f.b, f.a];
      segs.push({ a: [p[0], p[1]], b: [q[0], q[1]], t: 60, z: [p[2] + dz, q[2] + dz] });
    }
    if (!segs.length) return lost;
    const runs = chainSegments(segs.map((s) => ({ ...s, z0: 0 }))).map((rn) => ({ closed: rn.closed, pts: rn.pts.map((q) => { const s = segs.find((x) => Math.hypot(x.a[0] - q[0], x.a[1] - q[1]) < 80 || Math.hypot(x.b[0] - q[0], x.b[1] - q[1]) < 80); const near = s && Math.hypot(s.a[0] - q[0], s.a[1] - q[1]) < Math.hypot(s.b[0] - q[0], s.b[1] - q[1]) ? s.z[0] : s ? s.z[1] : 0; return [q[0], q[1], near]; }) }));
    return done(runs, runs[0]?.pts[0]?.[2] ?? 0, { level: r.storey });
  }
  return lost;
}

function keyOf(rec, runs, mesh) {
  return hash(JSON.stringify([rec.profile, rec.up, rec.out, rec.flip, runs.pieces.map((p) => p.pts.map((q) => q.map((v) => Math.round(v * 10) / 10)))], (k, v) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v)) + (mesh ? '' : ''));
}

// ---- writing
function bodyItem(w, mesh) {
  const xyz = mesh.points.map((p) => p.map((v) => round(w.u(v), 6)));
  if (w.v4) {
    const list = w.make('IFCCARTESIANPOINTLIST3D', xyz, ...(w.x3 ? [null] : []));
    return { item: w.make('IFCTRIANGULATEDFACESET', w.H(list), null, w.T('IFCBOOLEAN', true), mesh.tris.map((t3) => t3.map((i) => w.T('IFCPOSITIVEINTEGER', i + 1))), null), type: 'Tessellation' };
  }
  const points = xyz.map((p) => w.point3(p[0], p[1], p[2]));
  const faces = mesh.tris.map((t3) => w.H(w.make('IFCFACE', [w.H(w.make('IFCFACEOUTERBOUND', w.H(w.make('IFCPOLYLOOP', t3.map((i) => w.H(points[i])))), w.T('IFCBOOLEAN', true)))])));
  return { item: w.make('IFCFACETEDBREP', w.H(w.make('IFCCLOSEDSHELL', faces))), type: 'Brep' };
}
const covering = (w, rec) => (!w.v4 ? 'NOTDEFINED' : rec.mode === 'walls' && rec.where === 'foot' || rec.mode === 'room' && rec.where === 'foot' ? 'SKIRTINGBOARD' : 'MOLDING');

function rows(w, rec, key, mesh) {
  return [['Mode', 'IFCLABEL', rec.mode], ['Where', 'IFCLABEL', rec.where || ''], ['Hosts', 'IFCTEXT', rec.mode === 'walls' ? hostsText(rec.hosts) : rec.host || ''],
    ['Points', 'IFCTEXT', rec.mode === 'path' ? ptsText(w, rec.points) : ''], ['Closed', 'IFCBOOLEAN', !!rec.closed], ['Stop', 'IFCBOOLEAN', !!rec.stop],
    ['Up', 'IFCLENGTHMEASURE', round(w.u(rec.up || 0))], ['Out', 'IFCLENGTHMEASURE', round(w.u(rec.out || 0))], ['Flip', 'IFCBOOLEAN', !!rec.flip], ['Material', 'IFCLABEL', rec.material || ''],
    ['Profile', 'IFCTEXT', JSON.stringify(rec.profile)], ['ProfileId', 'IFCIDENTIFIER', rec.profile.id], ['State', 'IFCLABEL', 'ok'], ['ShapeKey', 'IFCIDENTIFIER', key],
    ['Length', 'IFCLENGTHMEASURE', round(w.u(mesh.length))],
    ['Role', 'IFCLABEL', rec.role || ''], ['Strip', 'IFCTEXT', rec.role === 'strip' ? JSON.stringify(cleanStrip(rec.strip)) : ''], ['Group', 'IFCIDENTIFIER', rec.group || '']];   // MW.878
}

/** Write (make when rec.id is null) the sweep's covering from its runs. → the express id. */
function write(w, rec, runs, guid) {
  const mesh = sweepMesh(rec.profile, runs.pieces, { up: rec.up || 0, out: rec.out || 0, flip: !!rec.flip });
  if (!mesh.tris.length) return null;
  let id = rec.id ?? null;
  if (!id) {
    const st = w.api.GetLine(w.mid, runs.level, false), g = w.gid(guid), name = w.L(rec.profile.name);
    id = w.make('IFCCOVERING', g, w.ownerHistory(), name, null, name, w.H(w.placeAt(st.ObjectPlacement.value, 0, 0, 0, 0)), null, null, covering(w, rec));
    w.noteGuid(g, id);
    w.contain(id, runs.level);
    w.associateMaterial(id, w.material(rec.material || tr('sweep.matname')));
  }
  const { item, type } = bodyItem(w, mesh);
  const strip = rec.role === 'strip' ? cleanStrip(rec.strip) : null;
  w.styleItem(item, w.surfaceStyle(strip ? tr('sweep.strip.matname') + ' ' + (strip.on ? strip.kelvin + ' K' : '-') : rec.material || tr('sweep.matname'), strip ? stripColor(strip) : [0.9, 0.88, 0.84], 0));
  w.setShape(id, [w.rep('body', 'Body', type, [item])]);
  const key = keyOf(rec, runs);
  w.upsertPset(id, SWEEP_PSET, rows(w, rec, key, mesh));
  w.upsertQto(id, SWEEP_QTO, [['Length', 'length', mesh.length], ['Volume', 'volume', mesh.volume]]);
  if (strip) writeStrip(w, id, mesh, runs, strip);
  return id;
}

/** MW.878: the light points along a strip, in the file's own unit and the storey's axes, with the mesh's box so the viewer can place them. */
function writeStrip(w, id, mesh, runs, strip) {
  const lamps = stripLamps(mesh, runs.pieces, strip);
  const xs = mesh.points.map((p) => p[0]), ys = mesh.points.map((p) => p[1]), zs = mesh.points.map((p) => p[2]);
  const box = [Math.min(...xs), Math.min(...ys), Math.min(...zs), Math.max(...xs), Math.max(...ys), Math.max(...zs)];
  w.upsertPset(id, STRIP_PSET, [['On', 'IFCBOOLEAN', strip.on], ['Kelvin', 'IFCREAL', strip.kelvin], ['Brightness', 'IFCREAL', strip.brightness],
    ['Lamps', 'IFCTEXT', lamps.map((l) => l.p.map((v) => round(w.u(v), 4)).join(',') + ',' + l.lumens).join(';')], ['Box', 'IFCTEXT', box.map((v) => round(w.u(v), 4)).join(',')]]);
}

const cleanSpec = (spec) => {
  const profile = cleanProfile(spec.profile);
  if (!profile) refuse('sweep.err.few');
  const v = validateProfile(profile);
  if (!v.ok) refuse('sweep.err.' + v.errors[0], { name: profile.name });
  if (!MODES.includes(spec.mode)) refuse('sweep.err.mode');
  const where = String(spec.where || (spec.mode === 'roof' ? 'eave' : spec.mode === 'floor' ? 'top' : 'foot'));
  return { mode: spec.mode, where, hosts: (spec.hosts || []).map((h) => ({ guid: String(h.guid), side: h.side === 'R' ? 'R' : 'L' })), host: String(spec.host || ''),
    points: (spec.points || []).map((q) => [Number(q[0]), Number(q[1]), Number(q[2]) || 0]), closed: !!spec.closed, stop: spec.stop !== undefined ? !!spec.stop : where === 'foot',
    up: Number(spec.up) || 0, out: Number(spec.out) || 0, flip: !!spec.flip, material: String(spec.material || ''), profile, storey: spec.storey ?? null,
    role: spec.role === 'cove' || spec.role === 'strip' ? spec.role : '', strip: spec.role === 'strip' ? cleanStrip(spec.strip) : null, group: String(spec.group || '') };
};

/** A sweep along its hosts as ONE element. spec: see cleanSpec (mode, where, hosts / host / points, stop, up, out, flip, material, profile). Errors: sweep.err.* */
export function addSweep(spec) {
  const rec = cleanSpec(spec);
  let made = null;
  return op((w) => { made ||= val(w.guid()); return addSweepIn(w, spec, made); });
}
/** MW.878: the same inside an op that is already running (a cove makes two sweeps in ONE undo step). → { id, ids, guid } */
export function addSweepIn(w, spec, guid = null) {
  const rec = cleanSpec(spec);
  if (rec.mode === 'walls' && !rec.hosts.length) refuse('sweep.err.nohost');
  if (rec.mode === 'path' && rec.points.length < 2) refuse('sweep.err.path');
  if (rec.mode === 'path') {   // a path has no host: it stands on the level given (GlobalId), else the first
    const lv = spec.storey ? w.byGuid(spec.storey) : readLevels(w)[0]?.id;
    if (!lv) refuse('model.err.nolevel');
    rec.storey = lv;
  }
  const runs = sweepRuns(w, rec);
  if (runs.lost || !runs.pieces.length) refuse('sweep.err.nohost');
  const g = guid || val(w.guid());
  const id = write(w, rec, runs, g);
  if (!id) refuse('sweep.err.nohost');
  return { id, ids: [id], guid: g };
}

/** Change what a sweep holds: any of profile, up, out, flip, stop, material, where (and for a light strip: strip). */
export function changeSweep(guid, ch) {
  return op((w) => changeSweepIn(w, guid, ch));
}
/** MW.878: the same inside an op that is already running. */
export function changeSweepIn(w, guid, ch) {
  const rec = readSweeps(w).find((x) => x.guid === guid);
  if (!rec) refuse('sweep.err.none');
  const next = cleanSpec({ ...rec, ...ch, hosts: ch.hosts || rec.hosts, host: rec.host });
  const runs = sweepRuns(w, { ...next, storey: rec.storey });
  if (runs.lost || !runs.pieces.length) refuse('sweep.err.nohost');
  write(w, { ...next, id: rec.id }, runs, guid);
  return { id: rec.id, ids: [rec.id] };
}
export function deleteSweep(guid) {
  return op((w) => {
    const rec = readSweeps(w).find((x) => x.guid === guid);
    if (!rec) refuse('sweep.err.none');
    w.dropProduct([rec.id]);
    return { id: rec.id, ids: [] };
  });
}

/** Every sweep follows its hosts. A host that is gone: the sweep stays as it is and says so. A changed profile (same id) is picked up. */
export function syncSweeps(w) {
  const list = readSweeps(w);
  if (!list.length) return 0;
  const own = new Map(allProfiles(w).map((p) => [p.id, p]));
  const C = context(w);
  let n = 0;
  for (const s of list) {
    if (!s.profile) continue;
    const profile = own.get(s.profileId) ? cleanProfile(own.get(s.profileId)) : s.profile;
    const rec = { ...s, profile };
    let runs = null;
    try { runs = sweepRuns(w, rec, C); } catch (e) { runs = null; }
    if (!runs || runs.lost || !runs.pieces.length) {
      if (s.state !== 'lost') { w.upsertPset(s.id, SWEEP_PSET, [['State', 'IFCLABEL', 'lost']]); n++; }
      continue;
    }
    const key = keyOf(rec, runs);
    if (key === s.key && s.state === 'ok') continue;
    write(w, rec, runs, s.guid);
    n++;
  }
  return n;
}

/** Lengths per profile and material. `split` (0.13 MU.3): express id → what else keeps two sweeps on rows of their own (object-units.js unitKey). */
export function sweepRows(w, split = () => '') {
  const by = new Map();
  for (const s of readSweeps(w)) {
    const name = s.profile?.name || s.profileId, k = name + '\u0000' + s.material + '\u0000' + split(s.id);
    const r = by.get(k) || { profile: name, material: s.material, length: 0, count: 0, ids: [], lost: 0 };
    r.length += s.length; r.count++; r.ids.push(s.id); if (s.state === 'lost') r.lost++;
    by.set(k, r);
  }
  return [...by.values()].sort((a, b) => a.profile.localeCompare(b.profile) || a.material.localeCompare(b.material));
}
export { ModelWriter };

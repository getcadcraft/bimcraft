/* SPDX-License-Identifier: Apache-2.0 */
/**
 * wall-shape.js — BimCraft's adapter for the wall Shape tools (0.9 WT.6, wall tool spec page 7; session walls-09, design in
 * docs/0.9-sessions/walls-09.md § WT.6 design). The geometry is lib/walls/shape.js (copied to dev/walls/ by tools/walls/sync.mjs);
 * this file reads and writes the IFC. No DOM: `node bin/test-bimcraft.mjs --wallshape` runs it in Node.
 *
 * On the wall (CadCraft_Wall, written only while set; '' clears):
 *   Profile    IFCTEXT  JSON { top: [[s, z]...], bottom: [[s, z]...] }  the wall's elevation outline: mm along it from its start, mm
 *                       above its base; a top line, a bottom line or both
 *   AttachTop  IFCIDENTIFIER  the GlobalId of a roof, floor slab or ceiling whose underside the wall's top follows
 *   AttachBase IFCIDENTIFIER  the GlobalId of a floor slab or ceiling whose top face the wall's base follows
 *   Slant      IFCLABEL  "deg" (single: both faces lean the same way) or "left,right" (double), from vertical, + to the wall's left
 *   ShapeKey   IFCIDENTIFIER  what the body was made from (so a regeneration that changes nothing writes nothing)
 * A shaped wall's Body is an IfcFacetedBrep ('Brep') of the joined plan outline with a top and base per vertex; an unshaped wall keeps its
 * extrusion. Curved walls too (walls-shape-10): the body runs along the chords of the plan's own outline, heights per vertex along the arc.
 *
 * Wall openings (a hole with no door or window): IfcOpeningElement voiding the wall, no filling, a box through the wall, placed in
 * the wall's axes like a door's opening; CadCraft_Opening Width, Height, Kind = 'wallopening'.
 *
 *   readShape(wall) → { profile, attachTop, attachBase, slant }       (parsed; nulls / '' when not set)
 *   attachChoices(w, wall) → [{ guid, kind: 'roof'|'floor'|'ceiling', label, top: bool, base: bool }]
 *   readWallOpenings(w, walls?) → [{ id, guid, wallGuid, storey, offset, width, height, sill }]
 *   ops (IfcEditor.modelChange, one undo step each): setWallShape(guid, { profile, attachTop, attachBase, slant }),
 *     addWallOpening({ wall, offset, width, height, sill, head?, reveal?, lintel? }), changeWallOpening(guid, { offset, width, height, sill }),
 *     removeWallOpenings(guids), setWallsShape(guids, changes) (several walls, one step: Attach top / base from a view)
 *   walls-shape-10: attachTargets(w) → what a wall can attach to with its place (for picking it in a view or in 3D) ·
 *     planOutline(w, wall, poly, cutZ, cache) → a slanted wall's outline at the plan's cut · withShapeCopies(op, moves) → a Copy
 *     (model-modify.js moveElements) that also carries each copied wall's shape and wall openings, one undo step ·
 *     the `copy` hook (model-ops.js copyLevel calls it through model-walls.js wallShapeHooks)
 * Errors (lang keys): wshape.err.curved, wshape.err.profile, wshape.err.low, wshape.err.nofit, wshape.err.attach.
 */
import { roofOutline } from './roof-outline.js';   // MW.1654
import { ensureWords } from './wall-host-words.js';   // MW.1653
import { taperOf, taperFaces } from './wall-taper.js';   // FX.1069
import { readWalls, setWallShapeHooks, regenWalls, writeWallShape, WALL_PSET } from './model-walls.js';
import { op } from './model-ops.js';
import { setCurtainRoofHooks, regenCurtainRoofs } from './model-curtain.js';
import { pinGuardProps } from './pin-core.js';   // MW.315
import { readDerived, storeyLoops } from './model-slabs.js';
import { readLevels } from './model-levels.js';
import { loopAt, ceilingLoop } from './model-rooms.js';
import { edgeKinds, roofGeometry, heightAt, ROOF_DEFAULTS } from './res-roof.js';
import { ids, val, inv4, mul4, apply4 } from './ifc-util.js';
import { round, ModelWriter } from './model-write.js';
import { groundLookup } from './res-terrain.js';
import { addGroundFollower } from './ground-followers.js';   // 0.14 MW.516: a wall's base on the ground
import { t as tr } from './i18n.js';
import { parseShape, hasShape, shapeBody, profileAt, lineBreaks, inPoly, checkProfile, cutOutline } from './walls/shape.js';
import { wallSide } from './quantities/rules.js';   // BK.11 (bk-quantities-10): the one stated measuring rule, shared with the schedules and TakeoffCraft
import { hostFrame, hostOffset, openingCut, arcAxisCurve, arcOf, profileCurve } from './model-arcs.js';   // walls-shape-10: curved walls
import { cleanHead, headProblem, openingArea, readHead, SHAPE_PSET } from './opening-heads.js';   // MW.266: shaped heads, reveal, lintel
import { headBody } from './head-body.js';
import { addOpening, deleteOpenings, readOpenings, dropOwnPset, keepClear, DOOR_TYPES, WINDOW_TYPES } from './model-openings.js';   // MW.266: Change to door / window / opening
import { syncResidential } from './res-follow.js';

export const OPENING_PSET = 'CadCraft_Opening';
export const WALL_OPENING = 'wallopening';
const PROUD = 10;
const fail = (key) => { ensureWords(); throw Object.assign(new Error(key), { key }); };

/** The wall's shape settings, parsed (readWalls carries them raw in wall.shape). */
export function readShape(wall) {
  const raw = wall?.shape;
  if (!raw) return { profile: null, attachTop: '', attachBase: '', slant: null };
  const sl = String(raw.slant || '').split(',').map((x) => Number(x.trim())).filter((x, i, a) => a.length && Number.isFinite(x));
  return parseShape(JSON.stringify({ profile: raw.profile ? safe(raw.profile) : null, attachTop: raw.attachTop || '', attachBase: raw.attachBase || '', slant: sl.length ? sl : null }));
}
const safe = (s) => { try { return JSON.parse(s); } catch (e) { return null; } };

// --------------------------------------------------------------------------------------------------------- attached surfaces
/** The surface an element gives: { frame (storey id), under(q) → z | null, over(q) → z | null, polys } in that storey's plan. */
function surfaceOf(w, guid, cache) {
  cache.surf ||= new Map();
  if (cache.surf.has(guid)) return cache.surf.get(guid);
  cache.D ||= readDerived(w);
  cache.levels ||= readLevels(w);
  cache.loops ||= new Map();
  const loops = (st) => { if (!cache.loops.has(st)) cache.loops.set(st, storeyLoops(w, st)); return cache.loops.get(st); };
  const D = cache.D;
  let s = null;
  const r = D.roofs.find((x) => x.guid === guid);
  if (r) {
    const wallsLv = cache.levels.find((l) => l.guid === r.walls);
    const L = wallsLv && loops(wallsLv.id), outline = L && roofOutline(r, L);
    if (outline) {
      const top = L.walls.reduce((m, x) => Math.max(m, x.baseOffset + x.height), 0) || wallsLv.height;
      const kinds = edgeKinds(outline.poly, L.walls, r), plate = Number.isFinite(r.plate) && r.plate > 0 ? r.plate : top;
      const plan = roofGeometry(outline.poly, kinds, { thickness: r.thickness, plate, fascia: Number.isFinite(r.fascia) ? r.fascia : ROOF_DEFAULTS.fascia, fasciaT: ROOF_DEFAULTS.fasciaT, soffit: r.soffit !== false });
      if (!plan.error) s = { kind: 'roof', frame: wallsLv.id, under: (q) => heightAt(plan, q), over: () => null, polys: plan.polys || plan.faces.map((f) => f.poly) };
    }
  }
  const f = !s && D.floors.find((x) => x.guid === guid);
  if (f) {
    const loop = loopNear(f.mode === 'building' ? loops(f.storey).outlines : loops(f.storey).rooms, f.seed);
    if (loop) s = { kind: 'floor', frame: f.storey, under: (q) => (inPoly(q, loop.poly) ? f.offset - f.thickness : null), over: (q) => (inPoly(q, loop.poly) ? f.offset : null), polys: [loop.poly] };
  }
  const c = !s && D.ceilings.find((x) => x.guid === guid);
  if (c) {
    const loop = c.mode === 'outline' ? ceilingLoop(c, null) : loopNear(c.mode === 'building' ? loops(c.storey).outlines : loops(c.storey).rooms, c.seed);
    if (loop) s = { kind: 'ceiling', frame: c.storey, under: (q) => (inPoly(q, loop.poly) ? c.height : null), over: (q) => (inPoly(q, loop.poly) ? c.height + c.thickness : null), polys: [loop.poly] };
  }
  cache.surf.set(guid, s);
  return s;
}
/** The loop a slab was made for: by its seed, else (a seed that fell on a free-standing wall inside the room) the smallest loop round it. */
function loopNear(list, seed) {
  return loopAt(list, seed) || list.filter((l) => inPoly(seed, l.poly)).sort((x, y) => Math.abs(x.area || 0) - Math.abs(y.area || 0))[0] || null;
}
/** The surface as the wall sees it: z(p) in the wall's own heights (0 at its base) for a point of its storey's plan, and the breaks. */
function surfaceForWall(w, wall, s, which) {
  const Mw = w.storeyWorld(wall.storey), Mt = w.storeyWorld(s.frame);
  const toT = mul4(inv4(Mt), Mw), fromT = mul4(inv4(Mw), Mt);
  const fn = which === 'top' ? s.under : s.over;
  return {
    z: (p) => { const q = apply4(toT, p[0], p[1], 0), z = fn([q[0], q[1]]); return z === null || z === undefined ? null : apply4(fromT, q[0], q[1], z)[2] - wall.baseOffset; },
    polys: s.polys.map((poly) => poly.map((q) => { const r = apply4(fromT, q[0], q[1], 0); return [r[0], r[1]]; })),
  };
}

/**
 * MW.196 (the audit's roof cover check): what a wall's top is attached to now: { kind: 'none' } (not attached), 'gone' (no such roof,
 * floor or ceiling any more), 'other' (a floor or ceiling), 'lost' (a roof with no surface to work out), or
 * { kind: 'roof', under(p) → the underside above the wall's base at a point of its storey's plan, null where no roof is above }.
 */
export function attachedTop(w, wall, cache = {}) {
  const guid = readShape(wall).attachTop;
  if (!guid) return { kind: 'none' };
  const s = surfaceOf(w, guid, cache);
  if (s?.kind === 'roof') return { kind: 'roof', under: surfaceForWall(w, wall, s, 'top').z };
  cache.D ||= readDerived(w);
  if (cache.D.roofs.some((x) => x.guid === guid)) return { kind: 'lost' };
  return { kind: [...cache.D.floors, ...cache.D.ceilings].some((x) => x.guid === guid) ? 'other' : 'gone' };
}

/**
 * MW.494: the roof `guid` as a curtain system on `storey` sees it (the same reader a wall's attach uses): { under(p) → mm above that
 * storey's floor at a point of its plan (null where no roof is above) } | { kind: 'gone' | 'lost' | 'other' }.
 */
export function roofUnderOf(w, guid, storey, cache = {}) {
  const s = surfaceOf(w, guid, cache);
  if (s?.kind === 'roof') return { kind: 'roof', under: surfaceForWall(w, { storey, baseOffset: 0 }, s, 'top').z };
  cache.D ||= readDerived(w);
  if (cache.D.roofs.some((x) => x.guid === guid)) return { kind: 'lost' };
  return { kind: [...cache.D.floors, ...cache.D.ceilings].some((x) => x.guid === guid) ? 'other' : 'gone' };
}

export function attachChoices(w, wall) {
  const D = readDerived(w), levels = readLevels(w), name = (id) => levels.find((l) => l.id === id)?.name || '';
  const out = [];
  for (const r of D.roofs) out.push({ guid: r.guid, kind: 'roof', label: tr('model.roof') + ' (' + name(levels.find((l) => l.guid === r.walls)?.id) + ')', top: true, base: false });
  for (const f of D.floors) out.push({ guid: f.guid, kind: 'floor', label: tr('model.floor.' + (f.kind || 'wood')) + ' (' + name(f.storey) + ')', top: true, base: true });
  for (const c of D.ceilings) out.push({ guid: c.guid, kind: 'ceiling', label: tr('model.ceiling') + ' (' + name(c.storey) + ')', top: true, base: true });
  return out;
}

// --------------------------------------------------------------------------------------------------------------- the body
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36) + s.length.toString(36); }

/** Work the shaped body out for a wall (plan mm, its own heights): → shapeBody's result. Throws wshape.err.low. */
export function bodyFor(w, wall, poly, cache = {}) {
  const H = heightsFor(w, wall, cache);
  return shapeBody(wall, poly, { topAt: H.topAt, baseAt: H.baseAt, breaks: H.breaks, slant: H.sh.slant });
}
/** The wall's top and base at a plan point (its own heights) from its profile and what it is attached to, and where they change slope. */
function heightsFor(w, wall, cache = {}) {
  const sh = readShape(wall), breaks = [];
  const ownTop = wall.height;
  const top = sh.profile?.top, bot = sh.profile?.bottom;
  for (const line of [top, bot]) if (line) for (const q of line) breaks.push(q[0]);
  const at = sh.attachTop ? surfaceOf(w, sh.attachTop, cache) : null, ab = sh.attachBase ? surfaceOf(w, sh.attachBase, cache) : null;
  const AT = at ? surfaceForWall(w, wall, at, 'top') : null, AB = ab ? surfaceForWall(w, wall, ab, 'base') : null;
  for (const S of [AT, AB]) if (S) breaks.push(...lineBreaks(wall, S.polys));
  const topAt = (p, s) => {
    let z = top ? profileAt(top, s) : ownTop;
    if (AT) { const a = AT.z(p); if (a !== null && (!top || a < z)) z = a; }
    return z;
  };
  const baseAt = (p, s) => {
    let z = bot ? profileAt(bot, s) : 0;
    if (AB) { const a = AB.z(p); if (a !== null && (!bot || a > z)) z = a; }
    return z;
  };
  return { sh, topAt, baseAt, breaks };
}
/** walls-shape-10: a slanted wall's outline where the plan cuts it (`cutZ` above the level's floor); the outline itself when it does not lean. */
export function planOutline(w, wall, poly, cutZ, cache = {}) {
  const sh = readShape(wall);
  if (!sh.slant) return poly;
  let H = null;
  try { H = heightsFor(w, wall, cache); } catch (e) { H = null; }
  return cutOutline(wall, poly, { slant: sh.slant, cut: cutZ - wall.baseOffset, topAt: H?.topAt || null, baseAt: H?.baseAt || null });
}

function writeShaped(w, wall, poly, host, cache, forced) {
  const sh = readShape(wall);
  if (!hasShape(sh)) { writeWallShape(w, wall, poly, host); return true; }
  const body = bodyFor(w, wall, poly, cache);
  const ang = Math.atan2(wall.b[1] - wall.a[1], wall.b[0] - wall.a[0]), c = Math.cos(ang), s = Math.sin(ang);
  const local = body.verts.map(([x, y, z]) => [(x - wall.a[0]) * c + (y - wall.a[1]) * s, -(x - wall.a[0]) * s + (y - wall.a[1]) * c, z]);
  const opens = (host.voids.get(wall.id) || []).map((op0) => { const q = w.readPset(op0, OPENING_PSET); if (!q) return null; const ow = Number(q.Width) * w.unitMm, oh = Number(q.Height) * w.unitMm; return [ow, oh, openingArea(w, op0, ow, oh)]; }).filter(Boolean);
  const key = hash(JSON.stringify([local.map((p) => p.map((v) => Math.round(v * 100))), body.faces, opens.map((o) => o.map((v) => Math.round(v))), round(wall.len, 2), round(wall.t, 2)]));
  if (!forced && w.readPset(wall.id, WALL_PSET)?.ShapeKey === key && isBrep(w, wall.id)) return false;
  const P = local.map(([x, y, z]) => w.H(w.point3(round(w.u(x)), round(w.u(y)), round(w.u(z)))));
  const faces = body.faces.map((f) => w.H(w.make('IFCFACE', [w.H(w.make('IFCFACEOUTERBOUND', w.H(w.make('IFCPOLYLOOP', f.map((i) => P[i]))), w.T('IFCBOOLEAN', true)))])));
  const brep = w.make('IFCFACETEDBREP', w.H(w.make('IFCCLOSEDSHELL', faces)));
  const axis = w.rep('axis', 'Axis', 'Curve2D', [arcOf(wall.a, wall.b, wall.bulge) ? arcAxisCurve(w, wall) : w.polyline2([[0, 0], [wall.len, 0]])]);
  w.setShape(wall.id, [axis, w.rep('body', 'Body', 'Brep', [brep])]);
  let openArea = 0, openVol = 0;
  for (const [ow, oh, oa] of opens) if (ow > 0 && oh > 0) { openArea += oa; openVol += oa * wall.t; }
  const tops = body.verts.slice(body.ring).map((v) => v[2]), bases = body.verts.slice(0, body.ring).map((v) => v[2]);
  const H = Math.max(...tops) - Math.min(...bases);
  w.upsertQto(wall.id, 'Qto_WallBaseQuantities', [['Length', 'length', wall.len], ['Width', 'length', wall.t], ['Height', 'length', H],
    ['GrossFootprintArea', 'area', body.footArea], ['GrossSideArea', 'area', body.sideArea], ['NetSideArea', 'area', wallSide({ gross: body.sideArea, openings: [{ area: openArea }] }).net],
    ['GrossVolume', 'volume', body.volume], ['NetVolume', 'volume', Math.max(0, body.volume - openVol)]]);
  w.upsertPset(wall.id, WALL_PSET, [['Length', 'IFCPOSITIVELENGTHMEASURE', round(w.u(wall.len))], ['Thickness', 'IFCPOSITIVELENGTHMEASURE', round(w.u(wall.t))], ['ShapeKey', 'IFCIDENTIFIER', key]]);
  if (sh.slant) for (const o of readWallOpenings(w, [wall])) writeOpeningBody(w, o.id, wall, o);   // their boxes reach through the leaning faces
  return true;
}
function isBrep(w, id) {
  const g = (x) => (x ? w.api.GetLine(w.mid, x.value ?? x, false) : null);
  const sh = g(w.api.GetLine(w.mid, id, false)?.Representation);
  return !!(sh?.Representations || []).some((h) => val(g(h)?.RepresentationType) === 'Brep');
}

// ----------------------------------------------------------------------------------------------------------- wall openings
export function readWallOpenings(w, walls = readWalls(w)) {
  const out = [], R = w.hostIndex(), byId = new Map(walls.map((x) => [x.id, x]));
  let list = [];
  try { list = ids(w.api, w.mid, 'IFCOPENINGELEMENT'); } catch (e) { return out; }
  for (const id of list) {
    const ps = w.readPset(id, OPENING_PSET);
    if (!ps || ps.Kind !== WALL_OPENING) continue;
    const wall = byId.get(R.voidHost.get(id));
    if (!wall) continue;
    const line = w.api.GetLine(w.mid, id, false), M = w.relMatrix(wall.lp, line.ObjectPlacement.value);
    out.push({ id, guid: val(line.GlobalId), wall: wall.id, wallGuid: wall.guid, storey: wall.storey, offset: hostOffset(wall, M, Number(ps.Width) * w.unitMm), width: Number(ps.Width) * w.unitMm, height: Number(ps.Height) * w.unitMm, sill: M[14] + wall.baseOffset, lp: line.ObjectPlacement.value, kind: WALL_OPENING, ...readExtras(w, id), ...hostedFrom(w, id) });
  }
  return out;
}
/** MW.1653: an opening repeated from the host of a hosted wall carries the host opening's GlobalId. */
const hostedFrom = (w, id) => { const from = w.readPset(id, 'CadCraft_HostedOpening')?.Source; return from ? { from: String(from) } : {}; };
const notHosted = (o) => { if (o?.from) fail('hostwall.err.derived'); };
function checkOpening(wall, o) {
  if (!(o.width >= 50 && o.height >= 50) || !Number.isFinite(o.offset) || !Number.isFinite(o.sill)) fail('wshape.err.nofit');
  if (o.offset < -0.5 || o.offset + o.width > wall.len + 0.5 || o.sill - wall.baseOffset < -0.5) fail('wshape.err.nofit');
  if (!wall.shape && o.sill - wall.baseOffset + o.height > wall.height + 0.5) fail('wshape.err.nofit');
  const bad = headProblem(o.head, o.width, o.height);   // MW.266
  if (bad) fail(bad);
  if (o.reveal?.depth !== undefined && o.reveal.depth !== null && !(o.reveal.depth > 0 && o.reveal.depth <= wall.t + 0.5)) fail('wshape.err.revealdepth');
  if (o.lintel) {
    const l = o.lintel;
    if (cleanHead(o.head)?.kind === 'circle') fail('wshape.err.lintelcircle');
    if (wall.bulge || readShape(wall).slant) fail('wshape.err.lintelwall');
    if (!(l.height >= 20) || !(l.bearing >= 0)) fail('wshape.err.lintelsize');
    if (o.offset - l.bearing < -0.5 || o.offset + o.width + l.bearing > wall.len + 0.5) fail('wshape.err.lintelends');
    if (!wall.shape && o.sill - wall.baseOffset + o.height + l.height > wall.height + 0.5) fail('wshape.err.lintelhigh');
  }
}

// ------------------------------------------------------------------------------------- MW.266: head, reveal, lintel (CadCraft_OpeningShape)
export const LINTEL_PSET = 'CadCraft_Lintel';
/** What an opening carries besides its box: { head, reveal: { finish, depth | null } | null, lintel: { height, bearing, material, guid } | null, through }. */
function readExtras(w, id) {
  const ps = w.readPset(id, SHAPE_PSET);
  if (!ps) return { head: null, reveal: null, lintel: null, through: null };
  const mm = (v) => (v === undefined || v === null ? null : Math.round(Number(v) * w.unitMm * 1e6) / 1e6);
  return {
    head: readHead(w, id),
    reveal: ps.RevealFinish ? { finish: String(ps.RevealFinish), depth: mm(ps.RevealDepth) } : null,
    lintel: ps.LintelHeight ? { height: mm(ps.LintelHeight), bearing: mm(ps.LintelBearing) || 0, material: String(ps.LintelMaterial || ''), guid: String(ps.Lintel || '') } : null,
    through: mm(ps.Through),
  };
}
/** The lintel: an IfcBeam over the head, placed on the opening (so it moves with it), a millimetre proud of each face so the faces do not flicker. */
function writeLintel(w, id, wall, o, had) {
  let beam = had ? w.productByGuid(had) : null;
  if (!o.lintel) { if (beam) w.dropProduct([beam]); return ''; }
  let guid = had;
  if (!beam) {
    guid = val(w.guid());
    const lp = w.placeAt(w.api.GetLine(w.mid, id, false).ObjectPlacement.value, 0, 0, 0, 0);
    beam = w.make('IFCBEAM', guid, w.ownerHistory(), w.L(tr('wshape.lintel')), null, w.L(o.lintel.material || tr('wshape.lintel')), w.H(lp), null, null, ...(w.v4 ? ['LINTEL'] : []));
    w.noteGuid(guid, beam);
    w.contain(beam, wall.storey);
  } else {
    const line = w.touch(beam); line.ObjectType = w.L(o.lintel.material || tr('wshape.lintel')); w.write(line);
  }
  const l = o.lintel, d = (taperOf(wall) ? Math.max(...Object.values(taperFaces(wall)).map(Math.abs)) : wall.t / 2) + 1, item = w.box(-l.bearing, -d, o.height, o.width + l.bearing, d, o.height + l.height);
  w.styleItem(item, w.surfaceStyle(tr('wshape.lintel'), [0.55, 0.56, 0.58], 0));
  w.setShape(beam, [w.rep('body', 'Body', 'SweptSolid', [item])]);
  w.upsertPset(beam, LINTEL_PSET, [['Length', 'IFCPOSITIVELENGTHMEASURE', round(w.u(o.width + 2 * l.bearing))], ['Height', 'IFCPOSITIVELENGTHMEASURE', round(w.u(l.height))], ['Material', 'IFCLABEL', l.material || '']]);
  return guid;
}
/** Replace the opening's CadCraft_OpeningShape (gone when it has no head, reveal or lintel) and make its lintel match. */
function writeExtras(w, id, wall, o) {
  const had = String(w.readPset(id, SHAPE_PSET)?.Lintel || '');
  const head = cleanHead(o.head), guid = writeLintel(w, id, wall, o, had);
  dropOwnPset(w, id, SHAPE_PSET);
  if (!head && !o.reveal?.finish && !o.lintel) return;
  const len = (v) => round(w.u(v)), rows = [['Head', 'IFCLABEL', head?.kind || 'flat'], ['Through', 'IFCPOSITIVELENGTHMEASURE', len(wall.t)]];
  if (head?.kind === 'arch') rows.push(['Rise', 'IFCPOSITIVELENGTHMEASURE', len(head.rise)]);
  if (head?.kind === 'rounded') rows.push(['Radius', 'IFCPOSITIVELENGTHMEASURE', len(head.radius)]);
  if (o.reveal?.finish) { rows.push(['RevealFinish', 'IFCLABEL', o.reveal.finish]); if (o.reveal.depth > 0) rows.push(['RevealDepth', 'IFCPOSITIVELENGTHMEASURE', len(o.reveal.depth)]); }
  if (o.lintel) rows.push(['LintelHeight', 'IFCPOSITIVELENGTHMEASURE', len(o.lintel.height)], ['LintelBearing', 'IFCLENGTHMEASURE', len(o.lintel.bearing)], ['LintelMaterial', 'IFCLABEL', o.lintel.material || ''], ['Lintel', 'IFCIDENTIFIER', guid]);
  w.upsertPset(id, SHAPE_PSET, rows);
}
/** After a wall's thickness changed: the shaped cuts and lintels of its openings are made again for it. */
function followThickness(w, wall, host) {
  const mine = (host?.voids.get(wall.id) || []).filter((id) => { const through = w.readPset(id, SHAPE_PSET)?.Through; return through !== undefined && Math.abs(Number(through) * w.unitMm - wall.t) > 0.5; });
  if (!mine.length) return;
  for (const o of readWallOpenings(w, [wall])) if (mine.includes(o.id)) writeOpeningBody(w, o.id, wall, o);
}
function writeOpeningBody(w, id, wall, o) {
  // through the whole wall: a slanted wall's faces move off by tan(slant) × height, so the box reaches that far too
  const sl = readShape(wall).slant, lean = sl ? Math.max(...sl.map((v) => Math.abs(Math.tan(v * Math.PI / 180)))) * (o.sill - wall.baseOffset + o.height) : 0;
  const d = (taperOf(wall) ? Math.max(...Object.values(taperFaces(wall)).map(Math.abs)) : wall.t / 2) + PROUD + lean;   // FX.1069: a tapered wall: out to its wider face
  const head = cleanHead(o.head);
  let item;
  if (head) {   // MW.266: the outline in the wall's face plane (arcs as arcs), pushed through the wall; a curved wall: its sag too
    const k = arcOf(wall.a, wall.b, wall.bulge), deep = d + (k ? k.R - Math.sqrt(Math.max(0, k.R * k.R - o.width * o.width / 4)) : 0);
    item = headBody(w, head, o.width, o.height, deep);   // MW.1647: shared with doors and windows
  } else {
    const cut = openingCut(wall, o, PROUD + lean);   // a curved wall: jambs along the radius (as its doors and windows)
    item = cut ? w.extrude(w.profile(cut), 0, o.height) : w.box(0, -d, 0, o.width, d, o.height);
  }
  w.setShape(id, [w.rep('body', 'Body', 'SweptSolid', [item])]);
  w.upsertPset(id, OPENING_PSET, [['Width', 'IFCPOSITIVELENGTHMEASURE', round(w.u(o.width))], ['Height', 'IFCPOSITIVELENGTHMEASURE', round(w.u(o.height))], ['Kind', 'IFCIDENTIFIER', WALL_OPENING]]);
  writeExtras(w, id, wall, o);
}
export function addWallOpening(spec) {
  const s = { ...spec };
  return op((w) => {
    const walls = readWalls(w), wall = walls.find((x) => x.guid === s.wall);
    if (!wall) fail('model.err.nowall');
    const o = { offset: s.offset, width: s.width, height: s.height, sill: Number.isFinite(s.sill) ? s.sill : wall.baseOffset };
    for (const k of ['head', 'reveal', 'lintel']) if (s[k]) o[k] = s[k];   // FX.1106: a head, reveal or lintel given with the opening is written with it (it was dropped; a second change set it)
    checkOpening(wall, o);
    keepClear(walls, wall, o);
    const g = val(w.guid());
    const id = putOpening(w, wall, o, g);
    regenWalls(w, wall.storey, [wall.guid]);
    return { id, ids: [id], made: new Map([[g, id]]) };
  });
}
/** One wall opening written into a wall (checked first): → its id. The caller brings the wall up to date. */
export function putOpening(w, wall, o, g) {
  if (o.lintel) o = { ...o, lintel: { ...o.lintel, guid: '' } };   // MW.266: a new opening makes its own lintel
  checkOpening(wall, o);
  const hf = hostFrame(wall, o.offset, o.width);   // a curved wall: square to it at the opening's middle
  const lp = w.placeAt(wall.lp, hf.x, hf.y, o.sill - wall.baseOffset, hf.ang);
  const id = w.make('IFCOPENINGELEMENT', g, w.ownerHistory(), w.L(tr('wshape.opening')), null, null, w.H(lp), null, null, ...(w.v4 ? ['OPENING'] : []));
  w.noteGuid(g, id);
  w.make('IFCRELVOIDSELEMENT', w.guid(), w.ownerHistory(), null, null, w.H(wall.id), w.H(id));
  writeOpeningBody(w, id, wall, o);
  return id;
}
export function changeWallOpening(guid, ch) {
  const c = { ...ch };
  return op((w) => {
    const walls = readWalls(w), o0 = readWallOpenings(w, walls).find((x) => x.guid === guid);
    if (!o0) fail('wshape.err.nofit');
    notHosted(o0);
    const wall = walls.find((x) => x.guid === o0.wallGuid), o = { ...o0 };
    for (const k of ['offset', 'width', 'height', 'sill']) if (Number.isFinite(c[k])) o[k] = c[k];
    for (const k of ['head', 'reveal', 'lintel']) if (k in c) o[k] = c[k];   // MW.266
    if (cleanHead(o.head)?.kind === 'circle') {
      // a circle has one size, its diameter (typed as the width or the height); it keeps its centre
      const dia = c.head?.dia > 0 ? c.head.dia : Number.isFinite(c.width) ? c.width : Number.isFinite(c.height) ? c.height : cleanHead(o0.head)?.kind === 'circle' ? o0.width : Math.min(o.width, o.height);
      if (!Number.isFinite(c.offset)) o.offset = o0.offset + (o0.width - dia) / 2;
      if (!Number.isFinite(c.sill)) o.sill = o0.sill + (o0.height - dia) / 2;
      o.width = dia; o.height = dia;
      if (!c.lintel) o.lintel = null;
    }
    checkOpening(wall, o);
    if (Math.abs(o.offset - o0.offset) > 0.5 || Math.abs(o.width - o0.width) > 0.5) keepClear(walls, wall, o, { was: o0 });
    const hf = hostFrame(wall, o.offset, o.width);
    w.movePlacement(o0.lp, hf.x, hf.y, o.sill - wall.baseOffset, hf.ang);
    writeOpeningBody(w, o0.id, wall, o);
    regenWalls(w, wall.storey, [wall.guid]);
    return { id: o0.id, ids: [o0.id] };
  });
}
export function removeWallOpenings(guids) {
  return op((w) => {
    const walls = readWalls(w), list = readWallOpenings(w, walls).filter((x) => guids.includes(x.guid));
    list.forEach(notHosted);
    if (list.length) w.dropProduct(list.map((x) => x.id));
    for (const st of new Set(list.map((x) => x.storey))) regenWalls(w, st, list.filter((x) => x.storey === st).map((x) => x.wallGuid));
    return { id: null, ids: [] };
  });
}

// ------------------------------------------------------------------------------------------- MW.266: opening <-> door or window
/** A wall opening becomes a door or a window of the default type at its width and height (flat head; reveal and lintel go). One undo step.
 *  sizeName({ Width, Height }): the name of a size the file does not have yet, as in replaceOpenings (element-replace.js). */
export function openingToElement(guid, kind, { sizeName = null } = {}) {
  let made = null;
  return op((w) => {
    const walls = readWalls(w), o = readWallOpenings(w, walls).find((x) => x.guid === guid);
    if (!o) fail('model.err.noopening');
    notHosted(o);
    const wall = walls.find((x) => x.guid === o.wallGuid);
    w.dropProduct([o.id]);
    made ||= { guid: val(w.guid()), openingGuid: val(w.guid()) };
    const type = (kind === 'window' ? WINDOW_TYPES : DOOR_TYPES)[0];
    const r = addOpening(w, { wall: wall.guid, typeKey: type.key, offset: o.offset, width: o.width, height: o.height, sill: o.sill, sizeName: sizeName?.({ Width: o.width, Height: o.height }) || null, ...made });
    regenWalls(w, wall.storey, [wall.guid]);
    syncResidential(w, wall.storey);
    return { id: r.id, ids: [r.id], made: new Map([[r.guid, r.id]]) };
  });
}
/** Doors and windows are taken out and their holes stay, as wall openings. One undo step. */
export function elementsToOpenings(guids) {
  const list = [...guids];
  let fresh = null;
  return op((w) => {
    const walls = readWalls(w), mine = readOpenings(w, null, walls).filter((o) => list.includes(o.guid));
    if (!mine.length) fail('model.err.noopening');
    fresh ||= mine.map(() => val(w.guid()));
    deleteOpenings(w, mine.map((o) => o.guid));
    const made = new Map(), ids2 = [];
    mine.forEach((o, i) => {
      const wall = walls.find((x) => x.id === o.wall);
      const id = putOpening(w, wall, { offset: o.offset, width: o.width, height: o.height, sill: Math.max(o.sill, wall.baseOffset) }, fresh[i]);
      made.set(fresh[i], id); ids2.push(id);
    });
    for (const st of new Set(mine.map((o) => o.storey))) { regenWalls(w, st, mine.filter((o) => o.storey === st).map((o) => o.wallGuid)); syncResidential(w, st); }
    return { id: ids2[0] ?? null, ids: [], made };
  });
}

// ------------------------------------------------------------------------------------------------------------- the shape op
export function setWallShape(guid, changes) {
  const ch = structuredClone(changes);
  return op((w) => {
    const wall = readWalls(w).find((x) => x.guid === guid);
    if (!wall) fail('model.err.nowall');
    applyShape(w, wall, ch);
    regenWalls(w, wall.storey, [guid]);
    return { id: wall.id, ids: [wall.id] };
  });
}
/** MW.1346: the same inside another op (sh3d-model.js). The caller brings the wall up to date. */
export function setWallShapeIn(w, wall, changes) { applyShape(w, wall, structuredClone(changes)); }
/** walls-shape-10: the same change on several walls as ONE undo step (Attach top / base and Slant from a view: pick walls, then the roof). */
export function setWallsShape(guids, changes) {
  const ch = structuredClone(changes), list = [...guids];
  return op((w) => {
    const all = readWalls(w), walls = list.map((g) => all.find((x) => x.guid === g)).filter(Boolean);
    if (!walls.length) fail('model.err.nowall');
    for (const wall of walls) applyShape(w, wall, ch);
    for (const st of new Set(walls.map((x) => x.storey))) regenWalls(w, st, walls.filter((x) => x.storey === st).map((x) => x.guid));
    return { id: walls[0].id, ids: walls.map((x) => x.id) };
  });
}
function applyShape(w, wall, ch) {
  {
    const cur = readShape(wall), next = { ...cur };
    if ('profile' in ch) next.profile = ch.profile && (ch.profile.top || ch.profile.bottom) ? { top: ch.profile.top || null, bottom: ch.profile.bottom || null } : null;
    if ('attachTop' in ch) next.attachTop = ch.attachTop || '';
    if ('attachBase' in ch) next.attachBase = ch.attachBase || '';
    if ('slant' in ch) next.slant = Array.isArray(ch.slant) && ch.slant.some((v) => Math.abs(v) > 1e-9) ? ch.slant.map(Number) : null;
    if (JSON.stringify(next) !== JSON.stringify(cur)) pinGuardProps(w, wall.id, ['shape']);   // MW.315: a pinned wall keeps the shape of its top and base (profile, attach, slant)
    // points the wall already has past its ends (a made-editable wall's mitred corner) may stay there
    const had = [...(cur.profile?.top || []), ...(cur.profile?.bottom || [])].map((q) => q[0]);
    const over = [Math.max(0, -Math.min(0, ...had)), Math.max(0, Math.max(wall.len, ...had) - wall.len)];
    if (next.profile) { checkProfile(next.profile.top, wall.len, over); checkProfile(next.profile.bottom, wall.len, over); }
    if (next.slant && !(next.slant.length <= 2 && next.slant.every((v) => Number.isFinite(v) && Math.abs(v) < 60))) fail('wshape.err.slant');
    const choices = new Map(attachChoices(w, wall).map((x) => [x.guid, x]));
    if (next.attachTop && !choices.get(next.attachTop)?.top) fail('wshape.err.attach');
    if (next.attachBase && !choices.get(next.attachBase)?.base) fail('wshape.err.attach');
    const pr = next.profile ? JSON.stringify({ ...(next.profile.top ? { top: next.profile.top } : {}), ...(next.profile.bottom ? { bottom: next.profile.bottom } : {}) }) : '';
    w.upsertPset(wall.id, WALL_PSET, [['Profile', 'IFCTEXT', pr], ['AttachTop', 'IFCIDENTIFIER', next.attachTop], ['AttachBase', 'IFCIDENTIFIER', next.attachBase], ['Slant', 'IFCLABEL', next.slant ? next.slant.join(',') : ''], ['ShapeKey', 'IFCIDENTIFIER', '']]);
  }
}

// ------------------------------------------------------------------------------------------ MW.516: the base of a wall on the ground
export const GROUND_STEP = 200;   // mm: the step of a stepped base (8 in. in an imperial project, the footing's step)
/**
 * The wall's bottom line on the ground: for each `step` length the LOWEST finished ground along it, as mm above the wall's base (negative = below), level across the step
 * and a jump to the next. `ground` = res-terrain's groundLookup(w, storey) (the wall's own plan frame). null where the wall has no ground under it.
 */
export function groundBottom(wall, ground, step = GROUND_STEP) {
  const L = wall.len, u = [(wall.b[0] - wall.a[0]) / L, (wall.b[1] - wall.a[1]) / L], n = Math.max(1, Math.ceil(L / step - 1e-9));
  const zs = [];
  for (let i = 0; i < n; i++) {
    const s0 = i * step, s1 = Math.min(L, (i + 1) * step), k = Math.max(2, Math.ceil((s1 - s0) / 50));
    let lo = Infinity;
    for (let j = 0; j <= k; j++) { const s = s0 + (s1 - s0) * j / k, g = ground(wall.a[0] + u[0] * s, wall.a[1] + u[1] * s); if (g !== null && g < lo) lo = g; }
    zs.push(Number.isFinite(lo) ? Math.round((lo - wall.baseOffset) * 10) / 10 : null);
  }
  if (zs.every((z) => z === null)) return null;
  let last = zs.find((z) => z !== null);
  for (let i = 0; i < zs.length; i++) { if (zs[i] === null) zs[i] = last; else last = zs[i]; }
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = i ? Math.min(L, i * step + 0.5) : 0, b = Math.min(L, (i + 1) * step);
    if (out.length && out[out.length - 1][1] === zs[i]) { out[out.length - 1] = [b, zs[i]]; continue; }
    if (a >= b) continue;
    out.push([a, zs[i]], [b, zs[i]]);
  }
  for (let i = 1; i < out.length; i++) if (out[i][0] <= out[i - 1][0]) out[i][0] = out[i - 1][0] + 0.25;
  return out.length >= 2 ? out : null;
}
/** Sets the wall's bottom line from the ground and keeps the flag; inside a writer. Returns true when the shape was written. */
function applyOnGround(w, wall, step, ground) {
  const cur = readShape(wall), line = ground ? groundBottom(wall, ground, step) : null;
  if (!line) return false;
  const next = { top: cur.profile?.top || null, bottom: line };
  checkProfile(next.bottom, wall.len);
  w.upsertPset(wall.id, WALL_PSET, [['Profile', 'IFCTEXT', JSON.stringify({ ...(next.top ? { top: next.top } : {}), bottom: next.bottom })], ['ShapeKey', 'IFCIDENTIFIER', '']]);
  return true;
}
/** What the wall says about its base: { onGround, step } (mm). */
export function readBaseOnGround(w, wall) {
  const ps = w.readPset(wall.id, WALL_PSET) || {};
  return { onGround: ps.GroundBase === true || ps.GroundBase === 'true', step: Number(ps.GroundStep) * w.unitMm > 0 ? Number(ps.GroundStep) * w.unitMm : GROUND_STEP };
}
/** Base on the ground (or off): the wall's underside follows the ground in steps. Off keeps the profile as it is (the person edits it with Edit wall profile). One undo step. */
export function setWallBaseOnGround(guid, { onGround = true, step = GROUND_STEP } = {}) {
  return op((w) => {
    const wall = readWalls(w).find((x) => x.guid === guid);
    if (!wall) fail('model.err.nowall');
    if (wall.bulge) fail('wshape.err.curved');
    if (!(step >= 20 && step <= 5000)) fail('wshape.err.step');
    pinGuardProps(w, wall.id, ['shape']);
    if (onGround) {
      if (!applyOnGround(w, wall, step, groundLookup(w, wall.storey))) fail('wshape.err.noground');
    }
    w.upsertPset(wall.id, WALL_PSET, [['GroundBase', 'IFCBOOLEAN', !!onGround], ['GroundStep', 'IFCLENGTHMEASURE', round(w.u(step))]]);
    regenWalls(w, wall.storey, [guid]);
    return { id: wall.id, ids: [wall.id] };
  });
}
/** After the ground or a pad changed (res-terrain calls it in the same undo step): walls flagged GroundBase get their bottom line again. */
export function rebuildWallBasesOnGround(w) {
  let n = 0, walls = [];
  try { walls = readWalls(w); } catch (e) { return 0; }
  const by = new Map();
  for (const wall of walls) {
    if (wall.bulge) continue;
    const st = readBaseOnGround(w, wall);
    if (!st.onGround) continue;
    const g = groundLookup(w, wall.storey);
    if (!g || !applyOnGround(w, wall, st.step, g)) continue;
    by.set(wall.storey, [...(by.get(wall.storey) || []), wall.guid]); n++;
  }
  for (const [stn, list] of by) regenWalls(w, stn, list);
  return n;
}
addGroundFollower(rebuildWallBasesOnGround);

// ------------------------------------------------------------------------------- what a wall can attach to, with its place
/**
 * walls-shape-10: every roof, floor and ceiling a wall can attach to, with where it is, so a view or the 3D view can pick it:
 * → [{ guid, kind, label, top, base, id (expressID | null), storey (the storey its plan is in), polys (that storey's plan, mm),
 *      z0, z1 (mm above that storey's floor: its lowest underside and highest top) }]. One with no surface now (a roof whose walls
 * are gone) is left out.
 */
export function attachTargets(w) {
  const cache = {}, out = [];
  for (const c of attachChoices(w, null)) {
    const s = surfaceOf(w, c.guid, cache);
    if (!s) continue;
    let z0 = Infinity, z1 = -Infinity;
    const see = (q) => { for (const z of [s.under(q), s.over(q)]) if (z !== null && z !== undefined && Number.isFinite(z)) { z0 = Math.min(z0, z); z1 = Math.max(z1, z); } };
    for (const poly of s.polys) {
      const m = [poly.reduce((t, q) => t + q[0], 0) / poly.length, poly.reduce((t, q) => t + q[1], 0) / poly.length];
      see(m);
      for (const q of poly) see([q[0] + (m[0] - q[0]) * 1e-3, q[1] + (m[1] - q[1]) * 1e-3]);   // just inside each corner (faces meet on their edges, where either may answer)
    }
    if (!Number.isFinite(z0)) continue;
    out.push({ ...c, id: w.byGuid(c.guid) ?? null, storey: s.frame, polys: s.polys, z0, z1 });
  }
  return out;
}

// --------------------------------------------------------------------------------------- copies carry the shape (walls-shape-10)
/**
 * The shape settings and wall openings of `src` (a readWalls row, read BEFORE the copy was made or of another level) written onto the
 * wall `dstGuid`. `guidFor(key)` gives the copy's GlobalId for a source GlobalId (fixed on the first run, so Redo makes the same ones);
 * `attach(guid)` names what the copy attaches to for a source target ('' = that target has no copy: the link is dropped).
 * `openings` = readWallOpenings rows of the source. A wall opening that no longer fits is left out, never an error. → true when
 * anything was written (the caller brings the walls up to date: regenWalls with the copy forced).
 */
function copyShape(w, src, dstGuid, { guidFor, attach = (g) => g, openings = [] } = {}) {
  const dst = readWalls(w).find((x) => x.guid === dstGuid);
  if (!dst) return false;
  let wrote = false;
  if (src.shape) {
    const sh = readShape(src), at = sh.attachTop ? attach(sh.attachTop) || '' : '', ab = sh.attachBase ? attach(sh.attachBase) || '' : '';
    const pr = sh.profile ? JSON.stringify({ ...(sh.profile.top ? { top: sh.profile.top } : {}), ...(sh.profile.bottom ? { bottom: sh.profile.bottom } : {}) }) : '';
    if (pr || at || ab || sh.slant) {
      w.upsertPset(dst.id, WALL_PSET, [['Profile', 'IFCTEXT', pr], ['AttachTop', 'IFCIDENTIFIER', at], ['AttachBase', 'IFCIDENTIFIER', ab], ['Slant', 'IFCLABEL', sh.slant ? sh.slant.join(',') : ''], ['ShapeKey', 'IFCIDENTIFIER', '']]);
      dst.shape = { profile: pr, attachTop: at, attachBase: ab, slant: sh.slant ? sh.slant.join(',') : '' };
      wrote = true;
    }
  }
  for (const o of openings.filter((x) => x.wallGuid === src.guid)) {
    if (o.from && dst.hostTie) continue;   // MW.1653: the hosted copy takes these from its own host
    try { putOpening(w, dst, { offset: o.offset, width: o.width, height: o.height, sill: o.sill - src.baseOffset + dst.baseOffset, head: o.head, reveal: o.reveal, lintel: o.lintel }, guidFor(o.guid)); wrote = true; } catch (e) { if (!e.key) throw e; }
  }
  return wrote;
}
const joinJournals = (a, b) => {
  if (!a) return b; if (!b) return a;
  const before = new Map(a.before);
  for (const [id, line] of b.before) if (!before.has(id) && !a.created.includes(id)) before.set(id, line);
  return { created: [...a.created, ...b.created], before, retyped: [...(a.retyped || []), ...(b.retyped || [])] };
};
/**
 * A Copy of walls (model-modify.js moveElements(moves, { copy: true })) that also carries each copied wall's profile, slant, attachments
 * (to the same roof, floor or ceiling: it is still there) and wall openings: the copy's op, then this one, as ONE undo step.
 * `moves` = the list given to moveElements (the copies come back in its order).
 */
export function withShapeCopies(copyOp, moves) {
  const list = moves.map((m) => m.guid), keep = new Map();
  let pairs = [], srcWalls = [], srcOpenings = [];
  const carry = op((w) => {
    const fresh = (key) => { if (!keep.has(key)) keep.set(key, val(w.guid())); return keep.get(key); };
    const done = [];
    for (const [srcGuid, dstGuid] of pairs) {
      const src = srcWalls.find((x) => x.guid === srcGuid);
      if (src && copyShape(w, src, dstGuid, { guidFor: fresh, openings: srcOpenings })) done.push(dstGuid);
    }
    const walls = readWalls(w);
    for (const st of new Set(done.map((g) => walls.find((x) => x.guid === g)?.storey).filter((x) => x !== undefined))) regenWalls(w, st, done);
    return { id: null, ids: [] };
  });
  return (ed) => {
    const w0 = new ModelWriter(ed.W, ed.api, ed.mid);
    srcWalls = readWalls(w0).filter((x) => list.includes(x.guid));
    srcOpenings = srcWalls.length ? readWallOpenings(w0, srcWalls) : [];
    const r = copyOp(ed);
    if (!srcWalls.some((x) => x.shape) && !srcOpenings.length) return r;
    const w1 = new ModelWriter(ed.W, ed.api, ed.mid), ids = r.ids || [];
    pairs = [];
    list.forEach((g, i) => { const id = ids[i]; if (id === undefined || id === null) return; const dg = w1.guidOf(id); if (dg && dg !== g && srcWalls.some((x) => x.guid === g)) pairs.push([g, dg]); });
    if (!pairs.length) return r;
    let r2 = null;
    try { r2 = carry(ed); } catch (e) { console.error(e); return r; }   // the copy stands; its shape could not be carried
    return { ...r, journal: joinJournals(r.journal, r2.journal) };
  };
}

/** Wall openings keep their place in the world when their wall's start slides along its line (as doors do); one that no longer fits refuses the change. */
function afterMove(w, before, after, guids) {
  const mine = readWallOpenings(w, after).filter((o) => guids.includes(o.wallGuid));
  for (const o of mine) {
    const A = before.find((x) => x.guid === o.wallGuid), B = after.find((x) => x.guid === o.wallGuid);
    if (!A || !B) continue;
    if (A.bulge || B.bulge) {   // a curved wall: the opening keeps its distance along the arc and is set square to it again
      if (!o.from && (o.offset < -0.5 || o.offset + o.width > B.len + 0.5)) fail('model.err.nofit');
      const hf = hostFrame(B, o.offset, o.width);
      w.movePlacement(o.lp, hf.x, hf.y, o.sill - B.baseOffset, hf.ang);
      writeOpeningBody(w, o.id, B, o);
      continue;
    }
    const uA = [(A.b[0] - A.a[0]) / A.len, (A.b[1] - A.a[1]) / A.len], uB = [(B.b[0] - B.a[0]) / B.len, (B.b[1] - B.a[1]) / B.len];
    const same = Math.abs(uA[0] * uB[1] - uA[1] * uB[0]) < 1e-9 && uA[0] * uB[0] + uA[1] * uB[1] > 0;
    const shift = same ? (B.a[0] - A.a[0]) * uA[0] + (B.a[1] - A.a[1]) * uA[1] : 0;
    const off = o.offset - shift;
    if (Math.abs(shift) > 1e-6) w.movePlacement(o.lp, off, 0, o.sill - B.baseOffset, 0);
    if (!o.from && (off < -0.5 || off + o.width > B.len + 0.5)) fail('model.err.nofit');   // MW.1653: a repeated opening is clipped again by wall-host.js
  }
}

setWallShapeHooks({ write: writeShaped, follow: followThickness, afterMove, copy: copyShape, openings: readWallOpenings, curtains: regenCurtainRoofs });
setCurtainRoofHooks({ under: roofUnderOf });   // MW.494: a curtain system's top attached to a roof reads it through this file

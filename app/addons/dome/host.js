/* SPDX-License-Identifier: Apache-2.0 */
/**
 * host.js — the Dome generator's adapter for BimCraft (copied from tools/dome/src/dome/hosts/bimcraft.js by tools/dome/sync.mjs). 0.11 DOME.2.
 *
 * The dome becomes ELEMENTS of the open model on a level: the ring beam (IfcFooting), the floor slab, the stem wall, the shell (IfcRoof, type
 * DOME_ROOF), the foam and the form membrane (IfcCovering), each a set of revolved solids (IfcRevolvedAreaSolid: the true surface of
 * revolution of a many-sided profile), with a colour, the `CadCraft_Dome` property set and base quantities. One placement is one undo step
 * (api.model.write); placing again replaces that dome's elements (found by the Job row of their property set) and nobody else's. z = 0 of the
 * dome (its floor) is the level's own height; its axis stands at the position typed in the panel. The openings are real gaps in the solids.
 *
 * 0.12 DOME.7 (bim-host): every piece kind is written: `rev` (IfcRevolvedAreaSolid, `at` moves its axis), `ext` (IfcExtrudedAreaSolid, holes as
 * voids), `mesh` (IfcTriangulatedFaceSet, a faceted b-rep in an IFC2X3 file), `bar` (IfcReinforcingBar, IfcSweptDiskSolid on the bar's path). An
 * element with `level` goes on a storey that height above the dome's floor: BimCraft's own level list is searched (1 mm), else addLevel makes the
 * storey in the same undo step; Remove takes the elements and leaves the levels. A door or window element (IFCDOOR / IFCWINDOW) is written with its
 * OverallWidth / OverallHeight and its base at its sill; with `fills` it also gets an IfcOpeningElement that voids its host (openingHostFor: the stem
 * wall, else the shell) and is filled by it, the relations BimCraft's own doors carry, so it lists in the door and window schedules.
 * BimCraft's Door and Window tools host only on walls BimCraft drew (CadCraft_Wall property set); the dome's stem wall is not one: the help says so.
 */
import { ids } from '../../ifc-util.js';
const ids_ = ids;   // (makeHost has a local `ids` of its own below)
import { readLevels, addLevel } from '../../model-levels.js';
import '../../wall-shape.js';   // registers BimCraft's writer for shaped walls (an arched entry front)
import { addWall, regenWalls, deleteWalls, updateWall, typeAt, readWalls, WALL_PSET } from '../../model-walls.js';
import { shiftDrawnFloor } from '../../model-floors.js';   // 0.12 DOME.18: an edited object of a moved dome goes with it
import { moveRampIn } from '../../model-ramps.js';
import { moveStairIn } from '../../res-stair.js';
import { planDomes, wordWhy, spare, joinedWords, OBJ_PSET, objectRows, readStored, designOf, freeName, roomBeside } from './lib/joinhost.js';   // 0.12 DOME.18: domes joined by standing them together
import { footprint, relate, joinRefusal, frontRefusal } from './lib/join.js';
import { refusal as insideRefusal } from '../../building-add.js';   // 0.12 FX.573: a dome may not stand inside another building of the model
import { readOpenings } from '../../model-openings.js';   // 0.12.1 DOME.13: "Adopt doors and windows"
import { classifyHosted } from './lib/adopt.js';
import { ARCH_FRAME_START } from './lib/openings.js';
import { nativeStem, stemHostFor, STEM_KIND } from './lib/stemwalls.js';
import { keepInStep, say } from './lib/keepstep.js';
import { writeDrawnFloor, readDrawnFloors, writeFloorShape, writeOpening } from '../../model-floors.js';
import { addCeiling, readDerived } from '../../model-slabs.js';   // 0.12 DOME.28: the ceiling over the top floor is BimCraft's own ceiling by outline   // 0.12.1 DOME.13: floors, ramps and steps as BimCraft's own objects
import { writeRampIn, readRamps, RAMP_DEFAULTS } from '../../model-ramps.js';
import { writeStairNew, readStairs } from '../../res-stair.js';
import { nativeParts, displayNames, hashOf, roundTo } from './lib/nativeparts.js';
import { psetRows, qtyRows, pieceFrame, pieceKind, liftPiece, fillerBase, fillerSize, isOpeningFiller, openingBox, openingHostFor, storeyHeights } from './lib/ifcout.js';

export const PSET = 'CadCraft_Dome';
const CLASSES = ['IFCFOOTING', 'IFCSLAB', 'IFCWALL', 'IFCWALLSTANDARDCASE', 'IFCROOF', 'IFCCOVERING', 'IFCBUILDINGELEMENTPROXY',
  'IFCDOOR', 'IFCWINDOW', 'IFCREINFORCINGBAR', 'IFCOPENINGELEMENT', 'IFCSTAIR', 'IFCSTAIRFLIGHT', 'IFCRAMP', 'IFCRAMPFLIGHT', 'IFCRAILING', 'IFCBEAM', 'IFCCOLUMN', 'IFCMEMBER', 'IFCPLATE'];   // IFCRAILING: 0.12 DOME.13 (ramps2) guards and handrails
const rgb = (hex) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(hex)); const n = m ? parseInt(m[1], 16) : 0xb8b8b0; return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
const round = (v, dp = 9) => Number(Number(v).toFixed(dp));
export const jobKey = (name) => 'dome|' + String(name || 'Dome').slice(0, 60);
/** 0.12 DOME.22: the dome elements of a model by job, read once per version of the file: Map job → [{ guid, opening, group }]. */
const domeMemo = new WeakMap();
function domeRows(w) {
  const f = w.api.file ? w.api.file(w.mid) : null, kept = f ? domeMemo.get(f) : null;
  if (kept && kept.v === f.version) return kept.rows;
  const rows = new Map();
  for (const cls of CLASSES) {
    let list = [];
    try { list = ids_(w.api, w.mid, cls); } catch { list = []; }
    for (const id of list) {
      let ps = null; try { ps = w.readPset(id, PSET); } catch { ps = null; }
      if (!ps || !ps.Job) continue;
      const guid = w.guidOf(id);
      if (!guid) continue;
      if (!rows.has(ps.Job)) rows.set(ps.Job, []);
      rows.get(ps.Job).push({ id, guid, opening: Number(ps.Opening) || 0, group: String(ps.Group || ''), key: String(ps.Key || ''), wallKind: String(ps.WallKind || '') });   // 0.12.1 DOME.27: the stem wall's pieces say what they are
    }
  }
  if (f) domeMemo.set(f, { v: f.version, rows });
  return rows;
}

/** How many of the file's angle units make a radian (1, or 180/π when the file measures in degrees). */
function angleUnit(w) {
  let k = 1;
  try {
    for (const id of ids(w.api, w.mid, 'IFCCONVERSIONBASEDUNIT')) {
      const u = w.api.GetLine(w.mid, id, false), type = u.UnitType && u.UnitType.value, name = u.Name && u.Name.value;
      if (String(type) === 'PLANEANGLEUNIT' && /deg/i.test(String(name))) k = 180 / Math.PI;
    }
  } catch { /* radians */ }
  return k;
}

function elementsOf(w, key) {
  const out = [];
  for (const cls of CLASSES) {
    let list = [];
    try { list = ids(w.api, w.mid, cls); } catch { list = []; }
    for (const id of list) { let ps = null; try { ps = w.readPset(id, PSET); } catch { ps = null; } if (ps && ps.Job === key) out.push(id); }
  }
  return [...new Set(out)];
}
/** 0.12.1 DOME.13: what a person can change in a BimCraft object this host wrote (kind 'floor' | 'ramp' | 'stair'), read back from the model (rounded to 0.01 mm), or null when it is gone. Its hash is stored beside it. */
export function nativeValues(w, id, kind) {
  const g = w.guidOf(id), l = w.api.GetLine(w.mid, id, false), name = (l && l.Name && l.Name.value) || '', r2 = (v) => roundTo(v, 2), pt = (q) => [r2(q[0]), r2(q[1])];
  if (kind === 'floor') { const f = readDrawnFloors(w).find((x) => x.guid === g); return f ? { name, st: f.storey, p: f.points.map(pt), t: r2(f.thickness), o: r2(f.offset), u: f.use, k: f.kind, ty: f.typeKey, h: f.openings.map((o) => o.points.map(pt)), ...(f.frame ? { fr: [r2(f.frame.spacing), r2(f.frame.direction), f.frame.joists3d] } : {}) } : null; }
  if (kind === 'ceiling') { const c = readDerived(w).ceilings.find((x) => x.guid === g); return c ? { name, st: c.storey, m: c.mode, p: (c.points || []).map(pt), h: r2(c.height), t: r2(c.thickness) } : null; }   // 0.12 DOME.28
  if (kind === 'ramp') { const r = readRamps(w).find((x) => x.guid === g); return r ? { name, st: r.storey, s: pt(r.start), a: roundTo(r.angle, 4), w: r2(r.width), r: r2(r.rise), tl: r.topLevel, m: r.mode, sl: roundTo(r.slope, 4), sh: r.shape, rad: r2(r.radius), d: r.dir, sw: roundTo(r.sweep, 4), th: r2(r.thickness), mr: r2(r.maxRise), l: r2(r.landing), len: r.mode === 'length' ? r2(r.length) : 0 } : null; }
  if (kind === 'stair') { const x = readStairs(w).find((y) => y.guid === g); return x ? { name, st: x.storey, k: x.kind, s: pt(x.start), a: roundTo(x.angle, 4), w: r2(x.width), rm: r2(x.riserMax), tr: r2(x.tread), tp: x.top, r: r2(x.rise), rl: x.railings, wl: !!x.well, tn: x.turn, tl: x.topLevel } : null; }
  return null;
}
/** 0.12.1 DOME.13: every door and window hosted on a BimCraft wall, with its wall and the wall's dome rows (adopt.js sorts them). */
export function hostedOpenings(w) {
  const walls = readWalls(w), list = [];
  for (const o of readOpenings(w, null, walls)) {
    const wl = walls.find((x) => x.guid === o.wallGuid);
    if (!wl) continue;
    let ps = null; try { ps = w.readPset(wl.id, PSET); } catch { ps = null; }
    list.push({ guid: o.guid, kind: o.kind, width: o.width, height: o.height, sill: o.sill, offset: o.offset, wall: { a: wl.a, b: wl.b, bulge: wl.bulge, job: (ps && ps.Job) || '', key: (ps && ps.Key) || '' } });
  }
  return list;
}
/** The parts that hang off a BimCraft object this host wrote: a ramp's or stair's flights and landings (IfcRelAggregates), a floor's openings (IfcRelVoidsElement). */
function nativeChildren(w, id) {
  const out = [];
  for (const rid of ids(w.api, w.mid, 'IFCRELAGGREGATES')) { const r = w.api.GetLine(w.mid, rid, false); if (r.RelatingObject?.value === id) for (const h of r.RelatedObjects || []) out.push(h.value); }
  for (const rid of ids(w.api, w.mid, 'IFCRELVOIDSELEMENT')) { const r = w.api.GetLine(w.mid, rid, false); if (r.RelatingBuildingElement?.value === id && r.RelatedOpeningElement) out.push(r.RelatedOpeningElement.value); }
  return out;
}
/** The BimCraft objects of this dome (Key → id) whose values no longer match the hash stored when they were written: the person edited them. */
export function editedIn(w, key) {
  const out = new Map();
  for (const id of elementsOf(w, key)) {
    let ps = null; try { ps = w.readPset(id, PSET); } catch { ps = null; }
    if (!ps || !ps.NativeHash) continue;
    let cur = null; try { cur = nativeValues(w, id, String(ps.NativeKind)); } catch { cur = null; }
    if (!cur || hashOf(cur) !== String(ps.NativeHash)) out.set(String(ps.Key), id);
  }
  return out;
}
/** The doors and windows a person put on a wall of ours (not the generator's own): their count. */
function personsOn(w, R, id, key) {
  let n = 0;
  for (const op of R.voids.get(id) || []) for (const f of R.fills.get(op) || []) { let ps = null; try { ps = w.readPset(f, PSET); } catch { ps = null; } if (!(ps && ps.Job === key)) n++; }
  return n;
}
/**
 * 0.12.1 DOME.19: placing again keeps a front wall (or stem wall) of ours that the person put doors or windows in, when the design still asks for exactly that wall (its ends,
 * curve, height, thickness and arched top, to 2 mm): the wall stays as it is with what is in it. A wall that changed is replaced as before, and what was in it goes with it.
 * → Map element index → wall id.
 */
function standingWalls(w, key, elements, at, storeyId) {
  const out = new Map();
  const mine = elementsOf(w, key).filter((id) => { let ps = null; try { ps = w.readPset(id, WALL_PSET); } catch { ps = null; } return !!ps; });
  if (!mine.length) return out;
  const R = w.hostIndex(), walls = readWalls(w), near = (a, b, tol = 2) => Math.abs(a - b) <= tol, taken = new Set();
  for (const id of mine) {
    if (!personsOn(w, R, id, key)) continue;
    const old = walls.find((x) => x.id === id);
    if (!old || old.storey !== storeyId) continue;
    let shape = ''; try { shape = String(w.readPset(id, WALL_PSET)?.Profile || ''); } catch { shape = ''; }
    const ei = elements.findIndex((e, i) => {
      if (taken.has(i) || e.native !== 'wall' || !e.wall) return false;
      const wl = e.wall, height = wl.top ? Math.max(...wl.top.map((q) => q[1])) : wl.height;
      if (!(near(old.a[0], wl.a[0] + at[0]) && near(old.a[1], wl.a[1] + at[1]) && near(old.b[0], wl.b[0] + at[0]) && near(old.b[1], wl.b[1] + at[1]))) return false;
      if (!(near(old.bulge || 0, wl.bulge || 0, 1e-4) && near(old.height, height) && near(old.t, wl.thickness, 6))) return false;
      return (shape || '') === (wl.top ? JSON.stringify({ top: wl.top }) : '');
    });
    if (ei >= 0) { out.set(ei, id); taken.add(ei); }
  }
  return out;
}
export function dropJob(w, key, info = null, keepIds = null) {
  // 0.12 (openings): an entry's front wall is one of BimCraft's own walls (CadCraft_Wall): it goes through BimCraft's own delete, which takes the openings and the doors
  // (also a door a person added with BimCraft's Door tool) with it; everything else as before
  let n = 0;
  const walls = elementsOf(w, key).filter((id) => !(keepIds && keepIds.has(id))).filter((id) => { let ps = null; try { ps = w.readPset(id, WALL_PSET); } catch { ps = null; } return !!ps; });
  if (walls.length && info) {   // 0.12 DOME.11: doors and windows a person put on these walls go with them (BimCraft's deleteWalls): count them so Remove can say so
    const R = w.hostIndex(); let mine = 0;
    for (const id of walls) for (const op of R.voids.get(id) || []) for (const f of R.fills.get(op) || []) { let ps = null; try { ps = w.readPset(f, PSET); } catch { ps = null; } if (!(ps && ps.Job === key)) mine++; }
    info.doors = (info.doors || 0) + mine;
  }
  if (walls.length) { const r = deleteWalls(w, walls.map((id) => w.guidOf(id)).filter(Boolean)); n += walls.length; for (const st of r.storeys) regenWalls(w, st); }
  const old = elementsOf(w, key).filter((id) => !(keepIds && keepIds.has(id)));
  const extra = [];   // 0.12.1 DOME.13: the flights, landings and openings of BimCraft's own ramps, steps and floors go with them
  let bim = 0; for (const id of old) { let ps = null; try { ps = w.readPset(id, PSET); } catch { ps = null; } if (ps && ps.NativeHash) { bim++; extra.push(...nativeChildren(w, id)); } }
  if (info) { info.bim = (info.bim || 0) + bim; info.children = (info.children || 0) + extra.length; }   // 0.12.1: what Remove says in plain words
  if (info) { try { info.edited = (info.edited || 0) + editedIn(w, key).size; } catch { /* a count only */ } }
  if (old.length) w.dropProduct([...old, ...extra]);
  return n + old.length;
}

/**
 * 0.12 DOME.18: before a moved dome is written again, what stays of it goes with it: its BimCraft walls (their doors and windows ride in them; writeElements then keeps the ones the
 * person put something in, where the design still asks for that wall) and the BimCraft objects the person edited.
 */
function shiftStaying(w, key, dx, dy) {
  if (!dx && !dy) return;
  const edited = new Set(editedIn(w, key).values()), storeys = new Set();
  for (const id of elementsOf(w, key)) {
    let ps = null, wp = null; try { ps = w.readPset(id, PSET); wp = w.readPset(id, WALL_PSET); } catch { ps = null; }
    if (wp) {
      const wall = readWalls(w).find((x) => x.id === id);
      if (wall) { storeys.add(wall.storey); updateWall(w, wall.guid, { a: [wall.a[0] + dx, wall.a[1] + dy], b: [wall.b[0] + dx, wall.b[1] + dy] }, { carryJoined: false }); }
      continue;
    }
    if (!edited.has(id) || !ps) continue;
    const g = w.guidOf(id), kind = String(ps.NativeKind);
    if (kind === 'floor') { const f = readDrawnFloors(w).find((x) => x.guid === g); if (f) shiftDrawnFloor(w, f, dx, dy); } else if (kind === 'ramp') moveRampIn(w, g, dx, dy); else if (kind === 'stair') moveStairIn(w, g, dx, dy);
    w.upsertPset(id, PSET, [['NativeHash', 'IFCLABEL', 'edited']]);   // still the person's own edited object after the move
  }
  for (const st of storeys) regenWalls(w, st);
}

/** The solid items of one piece, by kind: { items, type } where type is the IfcShapeRepresentation type those items go in, or null with nothing to draw. */
function itemsOfPiece(w, pc, ak) {
  const kind = pieceKind(pc);
  if (kind === 'rev') {
    if (!(pc.a1 > pc.a0) || !pc.profile || pc.profile.length < 3) return null;
    const f = pieceFrame(pc);
    const axis = w.make('IFCAXIS1PLACEMENT', w.H(w.point3(0, 0, 0)), w.H(w.dir(0, 1, 0)));
    return { items: [w.make('IFCREVOLVEDAREASOLID', w.H(w.profile(pc.profile)), w.H(w.axisFrame(f.origin, f.z, f.x)), w.H(axis), round((pc.a1 - pc.a0) * ak))], type: 'SweptSolid' };
  }
  if (kind === 'ext') {
    if (!((pc.outline || []).length >= 3) || !(pc.z1 > pc.z0)) return null;
    const prof = w.profileVoids(pc.outline, (pc.holes || []).filter((h) => h.length >= 3));
    return { items: [w.extrude(prof, pc.z0, pc.z1 - pc.z0)], type: 'SweptSolid' };
  }
  if (kind === 'mesh') {
    if ((pc.positions || []).length < 9 || (pc.indices || []).length < 3) return null;
    return w.bodyItems({ positions: pc.positions, indices: pc.indices });   // IFC4: IfcTriangulatedFaceSet, IFC2X3: a faceted b-rep (the placer's own writer)
  }
  const path = (pc.path || []).map((p) => [p[0], p[1], p[2]]);
  if (path.length < 2 || !(pc.dia > 0)) return null;
  if (pc.closed) path.push(path[0]);
  const line = w.polyline3(path), radius = round(w.u(pc.dia / 2));
  return { items: [w.v4 ? w.make('IFCSWEPTDISKSOLID', w.H(line), radius, null, null, null) : w.make('IFCSWEPTDISKSOLID', w.H(line), radius, null, 0, path.length - 1)], type: 'AdvancedSweptSolid' };
}
/** 0.12 DOME.11: in an IFC2X3 file IfcRoof.ShapeType is REQUIRED (found by tools/dome/ifccheck.mjs on the first IFC2X3 run: the writer's own default left it unset): the dome's DOME_ROOF where the file's enumeration has it, else NOTDEFINED. */
function roofExtra(w, e) {
  const sch = typeof w.fileSchema === 'function' ? w.fileSchema() : null, ent = sch && sch.entity('IFCROOF');
  const a = ent && ent.attrs.slice(8).find((x) => x.name === 'ShapeType');
  if (!a) return w.occExtra('IFCROOF', { ifc: { predefined: e.predefined } });
  const values = String(sch.table?.typ?.[a.t.tname]?.[2] || '').split(';'), want = e.predefined || 'NOTDEFINED';
  return ent.attrs.slice(8).map((x) => (x.name === 'ShapeType' ? w.E(values.includes(want) ? want : values.includes('NOTDEFINED') ? 'NOTDEFINED' : values[0]) : null));
}
/** The attributes after Tag of a reinforcing bar from the file's own schema: NominalDiameter and BarLength set, a PredefinedType (or IFC2X3 BarRole) when it has the word. */
function barExtra(w, e) {
  const dia = Math.max(0, ...e.pieces.map((p) => p.dia || 0));
  const len = e.pieces.reduce((t, p) => t + (p.bar ? p.path.reduce((l, q, k) => l + (k ? Math.hypot(q[0] - p.path[k - 1][0], q[1] - p.path[k - 1][1], q[2] - p.path[k - 1][2]) : 0), p.closed && p.path.length > 1 ? Math.hypot(p.path[0][0] - p.path.at(-1)[0], p.path[0][1] - p.path.at(-1)[1], p.path[0][2] - p.path.at(-1)[2]) : 0) : 0), 0);
  const sch = typeof w.fileSchema === 'function' ? w.fileSchema() : null, ent = sch && sch.entity('IFCREINFORCINGBAR');
  if (!ent) return [];
  return ent.attrs.slice(8).map((a) => {
    if (a.name === 'NominalDiameter') return round(w.u(dia), 6);
    if (a.name === 'BarLength') return round(w.u(len), 6);
    if (a.name === 'CrossSectionArea') return round(Math.PI * (w.u(dia) / 2) ** 2, 9);   // 0.12 DOME.11: required in IFC2X3 (found by ifccheck.mjs); the file's area unit is its length unit squared
    if (a.name === 'PredefinedType' || a.name === 'BarRole') { const values = String(sch.table?.typ?.[a.t.tname]?.[2] || '').split(';'), want = e.predefined || (a.name === 'BarRole' ? 'MAIN' : 'NOTDEFINED'); return w.E(values.includes(want) ? want : values.includes('NOTDEFINED') ? 'NOTDEFINED' : values[0]); }
    return null;
  });
}

/**
 * Write the element list into the model through a ModelWriter (inside api.model.write). → how many elements were made (the openings round doors and windows are
 * not counted). opts.levelName(n) = the name of the n-th storey this dome adds (n from 2).
 */
export function writeElements(w, storeyGuid, elements, key, at = [0, 0], opts = {}) {
  const st = w.byGuid(storeyGuid);
  if (!st) throw new Error('storey');
  const stl = w.api.GetLine(w.mid, st, false);
  // 0.12.1 DOME.13: a BimCraft object this host wrote that the person has since edited is left alone (counted in opts.report.kept) unless they chose "Replace my edits"
  const report = opts.report || {}, edited = opts.replaceEdits ? new Map() : editedIn(w, key), names = displayNames(elements), nm = (e) => names.get(e.key) || e.name;
  report.kept = edited.size; report.native = 0; report.nativeCovered = 0;
  const standing = standingWalls(w, key, elements, at, st), gone = {};
  { const R = w.hostIndex(); report.doorsKept = [...standing.values()].reduce((n0, id) => n0 + personsOn(w, R, id, key), 0); }
  dropJob(w, key, gone, new Set([...edited.values(), ...standing.values()]));
  report.doorsLost = gone.doors || 0;
  const sch = typeof w.fileSchema === 'function' ? w.fileSchema() : null;
  const ak = angleUnit(w);
  const styles = new Map();
  const styleFor = (hex, alpha) => { const k = hex + '|' + alpha; if (!styles.has(k)) styles.set(k, w.surfaceStyle('Dome ' + hex + (alpha < 1 ? ' ' + alpha : ''), rgb(hex), 1 - alpha)); return styles.get(k); };
  // the storeys: the one given, and one for each height an element asks for (found by elevation, to 1 mm, or made; nothing is ever removed)
  const floorElev = (readLevels(w).find((l) => l.guid === storeyGuid) || { elevation: 0 }).elevation;
  const storeys = new Map([[0, { id: st, lp: stl.ObjectPlacement.value }]]);
  storeyHeights(elements).forEach((h, i) => {
    const found = readLevels(w).find((l) => Math.abs(l.elevation - (floorElev + h)) <= 1);
    let id = found ? found.id : null;
    if (id === null) { const nl = addLevel(w, { name: typeof opts.levelName === 'function' ? opts.levelName(i + 2) : 'Floor ' + (i + 2), elevation: floorElev + h }); id = nl.id; }
    storeys.set(h, { id, lp: w.api.GetLine(w.mid, id, false).ObjectPlacement.value });
  });
  const made = new Map();   // element index → { id, lvl, base }
  let n = 0;
  // an arched entry front is one shaped wall up to its crown: the lunette's own element is inside it and is not written twice
  const inWall = new Set(elements.filter((e) => e.native === 'wall' && e.wall && e.wall.top && /front$/.test(e.key)).map((e) => e.key.replace(/front$/, 'lunette')));   // only an entry's FRONT has a lunette (0.12 DOME.16: a porch wall is shaped too and was skipped here)
  elements.forEach((e, ei) => {
    if (inWall.has(e.key)) { n++; return; }
    if (standing.has(ei)) {   // 0.12.1 DOME.19: the wall the person's doors are in stays
      const id = standing.get(ei);
      w.upsertPset(id, PSET, [['Job', 'IFCLABEL', key], ...psetRows(e)]);
      made.set(ei, { id, lvl: 0, base: 0, guid: w.guidOf(id), native: true }); n++;
      return;
    }
    if (edited.has(e.key)) { n += (e.covers && e.covers.length) || 1; if (e.native) report.nativeCovered += (e.covers && e.covers.length) || 1; return; }   // the person's edited object stays; the design's own copy is not written
    if (e.native === 'floor' || e.native === 'ramp' || e.native === 'stair' || e.native === 'ceiling') {   // 0.12.1 DOME.13: BimCraft's own Floor by outline, Ramp and Stair, through BimCraft's own writers
      const sp = e.spec, lvl = Number.isFinite(sp.level) && sp.level > 0 ? Math.round(sp.level * 1000) / 1000 : 0, sv = storeys.get(lvl) || storeys.get(0), sg = w.guidOf(sv.id), P = (q) => [q[0] + at[0], q[1] + at[1]];
      let id;
      if (e.native === 'floor') {
        const r = writeDrawnFloor(w, { storey: sg, points: sp.outline.map(P), kind: sp.frame ? 'wood' : 'concrete', use: 'floor', thickness: sp.thickness, offset: sp.offset, frame: sp.frame || null });   // 0.12 DOME.30: a framed floor
        id = r.id;
        if ((sp.holes || []).length) {
          for (const h of sp.holes) { const f0 = readDrawnFloors(w).find((x) => x.id === id); writeOpening(w, f0, h.map(P)); }
          writeFloorShape(w, readDrawnFloors(w).find((x) => x.id === id));
        }
      } else if (e.native === 'ceiling') {   // 0.12 DOME.28
        id = addCeiling(w, { storey: sv.id, mode: 'outline', points: sp.outline.map(P), height: sp.height, thickness: sp.thickness }).id;
      } else if (e.native === 'ramp') {
        id = writeRampIn(w, { ...RAMP_DEFAULTS, storey: sg, start: P(sp.start), angle: sp.angle, width: sp.width, rise: sp.rise, mode: 'slope', slope: sp.slope, maxRise: sp.maxRise, landing: sp.landing, thickness: sp.thickness, topLevel: '', ...(sp.shape === 'curved' ? { shape: 'curved', radius: sp.radius, dir: sp.dir } : {}) }).id;   // 0.12.1 DOME.35: a curved way down is BimCraft's curved Ramp
      } else {
        id = writeStairNew(w, { level: sg, start: P(sp.start), angle: sp.angle, kind: 'straight', width: sp.width, railings: 'none', top: 'rise', rise: sp.rise, riserMax: sp.riserMax, tread: sp.tread, well: false }).id;
      }
      const ln = w.touch(id); ln.Name = w.L(nm(e)); ln.ObjectType = w.L(nm(e)); w.write(ln);   // "Floor 1", "Raised area 1", "Ramp 1", "Steps 1": what Properties and the Model list show
      const hash = hashOf(nativeValues(w, id, e.native));
      w.upsertPset(id, PSET, [['Job', 'IFCLABEL', key], ...psetRows(e), ['NativeKind', 'IFCLABEL', e.native], ['NativeHash', 'IFCLABEL', hash]]);
      made.set(ei, { id, lvl, base: 0, nat: true, guid: w.guidOf(id) });
      n += (e.covers && e.covers.length) || 1; report.native++; report.nativeCovered += (e.covers && e.covers.length) || 1;
      return;
    }
    if (e.native === 'wall' && e.wall) {   // 0.12 (openings): the entry's flat front wall is BimCraft's own straight wall, so BimCraft's Door and Window tools host on it the ordinary way
      // 0.12 DOME.16: a porch's wall is a FRAMED wall (BimCraft's own interior stud wall at the porch's thickness), never the concrete type
      const wl = e.wall, tk = wl.framed ? typeAt('int-2x4', wl.thickness) || 'int-2x4' : typeAt('concrete-200', wl.thickness) || 'concrete-200';
      const height = wl.top ? Math.max(...wl.top.map((q) => q[1])) : wl.height;
      const nw = addWall(w, { storey: st, a: [wl.a[0] + at[0], wl.a[1] + at[1]], b: [wl.b[0] + at[0], wl.b[1] + at[1]], typeKey: tk, height, extSide: 'right', bulge: wl.bulge || 0 });   // 0.12 DOME.11: a stem wall is an arc (bulge) or a straight
      const wl2 = w.touch(nw.id); wl2.Name = w.L(e.name); wl2.ObjectType = w.L(e.objectType || e.name); w.write(wl2);   // as BimCraft's own rename does: the schedules' "In wall" column reads it
      w.upsertPset(nw.id, PSET, [['Job', 'IFCLABEL', key], ...psetRows(e)]);
      if (wl.top) w.upsertPset(nw.id, WALL_PSET, [['Profile', 'IFCTEXT', JSON.stringify({ top: wl.top })], ['ShapeKey', 'IFCIDENTIFIER', '']]);   // BimCraft's own wall profile; regenWalls below draws it
      made.set(ei, { id: nw.id, lvl: 0, base: 0, guid: nw.guid, native: true }); n++;
      return;
    }
    const base = fillerBase(e), lvl = Number.isFinite(e.level) && e.level > 0 ? Math.round(e.level * 1000) / 1000 : 0, sv = storeys.get(lvl) || storeys.get(0);
    const reps = new Map(), items = [];
    for (const src of e.pieces) {
      const r = itemsOfPiece(w, liftPiece(src, base), ak);
      if (!r) continue;
      if (!reps.has(r.type)) reps.set(r.type, []);
      reps.get(r.type).push(...r.items); items.push(...r.items);
    }
    if (!items.length && !e.container) return;   // 0.12 DOME.11 (ramps): an IfcRamp or IfcStair with no body of its own holds its flights and landings (IfcRelAggregates, below)
    const occ = sch && sch.entity(e.ifc) ? e.ifc : 'IFCBUILDINGELEMENTPROXY';
    const lp = w.placeAt(sv.lp, at[0], at[1], base - lvl, 0);
    const g = w.gid();
    const pre = e.predefined || (e.objectType ? 'USERDEFINED' : 'NOTDEFINED');
    const extra = isOpeningFiller(e) ? w.occExtra(occ, { ifc: { predefined: pre }, params: fillerSize(e) }) : occ === 'IFCREINFORCINGBAR' ? barExtra(w, e) : !w.v4 && occ === 'IFCROOF' ? roofExtra(w, e) : w.occExtra(occ, { ifc: { predefined: pre } });
    const id = w.make(occ, g, w.ownerHistory(), w.L(nm(e)), null, w.L(e.objectType || e.group), w.H(lp), null, w.L(e.key), ...extra);
    w.noteGuid(g, id);
    if (items.length) w.setShape(id, [...reps].map(([type, list]) => w.rep('body', 'Body', type, list)));
    const style = styleFor(e.color, e.alpha ?? 1);
    for (const it of items) w.styleItem(it, style);
    if (!e.parent) w.contain(id, sv.id);   // a flight or landing is part of its ramp or stair, not contained in the storey itself
    w.upsertPset(id, PSET, [['Job', 'IFCLABEL', key], ...psetRows(e)]);
    const q = qtyRows(e);
    if (q.length) w.upsertQto(id, 'Qto_CadCraftDomeBaseQuantities', q);
    made.set(ei, { id, lvl, base });
    n += 1 + (e.merged || 0);   // 0.12.1: a perimeter ramp's flights and landings written as ONE IfcRamp still count as the design's elements
  });
  // 0.12 DOME.11 (ramps): the flights and landings of a ramp or stair are aggregated into it, as BimCraft's own Ramp tool writes its ramps
  { const kids = new Map(); elements.forEach((e, ei) => { if (e.parent && made.has(ei)) { if (!kids.has(e.parent)) kids.set(e.parent, []); kids.get(e.parent).push(made.get(ei).id); } });
    elements.forEach((e, ei) => { if (kids.has(e.key) && made.has(ei)) w.make('IFCRELAGGREGATES', w.guid(), w.ownerHistory(), null, null, w.H(made.get(ei).id), kids.get(e.key).map((k) => w.H(k))); }); }
  // a door or window that fills an opening: the box through its host that BimCraft's own doors carry (IfcRelVoidsElement, IfcRelFillsElement)
  elements.forEach((e, ei) => {
    const m = made.get(ei);
    if (!m || !isOpeningFiller(e) || !Number.isFinite(e.fills)) return;
    // 0.12 DOME.11: with the stem as BimCraft walls, a door or window standing on the stem goes through the stem wall nearest to it (not the shell)
    const box = openingBox(e), sw = elements.find((x) => x.native === 'wall' && /^stemwall/.test(x.key)), sIdx = sw && !e.host ? stemHostFor(elements, box, sw.wall.height) : -1;
    const hi = sIdx >= 0 ? sIdx : openingHostFor(elements, e), host = made.get(hi);
    if (!host || !box) return;
    const PROUD = 10, sz = fillerSize(e, box), w2 = sz.width / 2, d2 = box.short / 2 + PROUD, sv = storeys.get(m.lvl) || storeys.get(0);
    const olp = w.placeAt(sv.lp, at[0] + box.cx, at[1] + box.cy, box.z0 - m.lvl, Math.atan2(box.uy, box.ux) * 180 / Math.PI);
    const og = w.gid();
    const opening = w.make('IFCOPENINGELEMENT', og, w.ownerHistory(), w.L(e.name), null, null, w.H(olp), null, null, ...(w.v4 ? ['OPENING'] : []));
    w.noteGuid(og, opening);
    w.setShape(opening, [w.rep('body', 'Body', 'SweptSolid', [w.extrude(w.profile([[-w2, -d2], [w2, -d2], [w2, d2], [-w2, d2]]), 0, sz.height)])]);
    w.make('IFCRELVOIDSELEMENT', w.guid(), w.ownerHistory(), null, null, w.H(host.id), w.H(opening));
    w.make('IFCRELFILLSELEMENT', w.guid(), w.ownerHistory(), null, null, w.H(opening), w.H(m.id));
    w.upsertPset(opening, PSET, [['Job', 'IFCLABEL', key]]);   // so Remove finds it
  });
  if (opts.report) { try { opts.report.objects = elementsOf(w, key).length; } catch { opts.report.objects = made.size; } }   // 0.12.1: how many objects the model holds for the placed elements (a ramp's flights are one object, a floor with its parts one)
  if ([...made.values()].some((m) => m.native)) regenWalls(w, st);   // BimCraft writes the wall's body and axis from its own record
  return n;
}

export function makeHost(api) {
  const t = api.t;
  // 0.12 FX.573: with more than one building in the model the dome no longer goes to "the lowest level" of the model. A dome already placed stays on its own level; a new one goes to
  // the level New building > Add to this model made for it (`useLevel`, kept until it is placed), else the lowest level as before.
  let target = null;
  const level = (name = null) => {
    const lv = typeof api.model.levels === 'function' ? api.model.levels() : [];
    if (!lv.length) throw new Error(t('dome.bim.nolevel'));
    if (name) { const prev = storedDomes().find((x) => x.id === jobKey(name)), hit = prev && lv.find((l) => l.guid === prev.storey); if (hit) return hit; }
    const tg = target && lv.find((l) => l.guid === target);
    return tg || lv[0];
  };
  // ---- 0.12 DOME.18: every dome keeps its own design in the model and is its own object; where two stand into each other each is trimmed by the other
  let storedMemo = null;
  /** The domes of the open model with their stored designs: [{ id (the job), name, input, spec, at, storey, z, joined: [jobs], options, ids }]. */
  function storedDomes() {
    const list = api.model.read((w) => {
      const f = w.api.file ? w.api.file(w.mid) : null;
      if (f && storedMemo && storedMemo.file === f && storedMemo.v === f.version) return storedMemo.list;
      const out = readStored(w, domeRows(w), PSET, readLevels(w));
      if (f) storedMemo = { file: f, v: f.version, list: out };
      return out;
    });
    return list || [];
  }
  const withResult = (x) => ({ ...x, result: designOf(x) });
  /**
   * Write the domes of a plan (joinhost.js planDomes) inside one write: each is written again from its own design (trimmed by its neighbors, or as it is when it has none); its walls
   * with the person's doors and the objects the person edited stay and go with it. main = { report } is filled for the dome marked `main`.
   */
  function writePlan(w, plan, main) {
    for (const x of plan) {
      const asWalls = !!x.options.stemWalls, base = { ...x.result, built: { ...x.result.built, elements: x.elements } };
      const ns = asWalls ? nativeStem(base) : null, withStem = ns && ns.info.ok ? { ...base, built: { ...base.built, elements: ns.elements } } : base;
      const np = x.options.nativeParts !== false ? nativeParts(withStem) : null, els = np ? np.elements : withStem.built.elements, rep = {};
      if (x.was) shiftStaying(w, x.id, x.at[0] - x.was[0], x.at[1] - x.was[1]);
      const n = writeElements(w, x.storey, els, x.id, x.at, { levelName: (k) => t('dome.bim.levelname', { n: k }), report: rep, replaceEdits: !!x.replaceEdits });
      const shell = elementsOf(w, x.id).find((id) => { let ps = null; try { ps = w.readPset(id, PSET); } catch { ps = null; } return !!ps && ps.Group === 'shell'; });
      if (shell) w.upsertPset(shell, OBJ_PSET, objectRows(x, t));
      if (main && x.main) Object.assign(main, { report: rep, n, np, stem: ns });
    }
  }
  /** The plan for the dome `me` placed or moved: who is written again. Throws in words when the arrangement is refused. */
  function planFor(stored, me) {
    const p = planDomes([...stored.filter((x) => x.id !== me.id).map(withResult), me], new Set([me.id]), stored.find((x) => x.id === me.id) || null);
    if (!p.ok) throw new Error(wordWhy(t, p.why));
    return p.plan;
  }
  /** 0.12 FX.573: the first OTHER building whose outline the dome's footprint reaches into: { building } | null. The dome's own building is left out. */
  function insideBuilding(result, lv, at) {
    if (typeof api.model.buildings !== 'function') return null;
    let list = null; try { list = api.model.buildings(); } catch { return null; }
    if (!Array.isArray(list) || list.length < 2) return null;
    const own = list.find((b) => (b.storeys || []).includes(lv.guid)), org = (own && own.origin) || [0, 0];
    const others = new Map(list.filter((b) => b !== own && b.hull && b.hull.length >= 3).map((b) => [b.guid, { name: b.name, hull: b.hull }]));
    if (!others.size) return null;
    let loops = []; try { loops = footprint(result); } catch { return null; }
    const pts = (loops[0] || []).map((p) => [org[0] + at[0] + p[0], org[1] + at[1] + p[1]]);
    return pts.length >= 3 ? insideRefusal(others, { points: pts }) : null;
  }
  async function placeDome(result) {
    const lv = level(result.design.name), key = jobKey(result.design.name), opt = (id, dflt) => (result.hostOptions && id in result.hostOptions ? !!result.hostOptions[id] : dflt);
    // 0.12 DOME.11: "Stem wall as BimCraft walls": the stem ring becomes BimCraft's own arc and straight walls (default off: the file is the same as before)
    const asWalls = opt('stemWalls', false);
    // 0.12.1 DOME.13: "Floors, raised areas and ramps as BimCraft objects" (default on): floors, raised areas, straight ways down and flights of steps are BimCraft's own objects
    const useNative = opt('nativeParts', true);
    const stored = storedDomes(), prev = stored.find((x) => x.id === key) || null;
    const me = { id: key, name: String(result.design.name || 'Dome').slice(0, 60), result, input: result.input || {}, spec: result.spec || null, at: [Number((result.at || [])[0]) || 0, Number((result.at || [])[1]) || 0], storey: lv.guid, z: lv.elevation || 0, joined: prev ? prev.joined : [], options: { nativeParts: useNative, stemWalls: asWalls } };
    // 0.12 FX.573: a dome may not stand inside ANOTHER building of the model (New building > Add to this model makes the others; its own building is left out)
    { const hit = insideBuilding(result, lv, me.at); if (hit) throw new Error(t('dome.bim.inside', { name: me.name, building: hit.building })); }
    let plan;
    // (refused: a dome under another name standing on one that is there. Say what to do about it.)
    try { plan = planFor(stored, me); } catch (err) { throw new Error(String((err && err.message) || err) + ' ' + t('dome.join18.placehint')); }
    const mine = plan.find((x) => x.id === key);
    Object.assign(mine, { main: true, replaceEdits: opt('replaceEdits', false) });
    const main = {};
    await api.model.write(t('dome.bim.place.label'), (w) => { writePlan(w, plan, main); return main.n; });
    if (target && lv.guid === target) target = null;   // it is placed: the next new dome starts from the lowest level again unless a building asks otherwise
    if (skinHidden) await hideSkin(key, true);   // placing again replaced the elements: the skin stays hidden if the person had hidden it
    const report = main.report, np = main.np, ns = main.stem;
    const said = placedSaid(main.n, mine.elements.length, report, np, lv) + (asWalls && ns ? ' ' + stemSaid(result, ns.info) : '') + (np ? ' ' + nativeSaid(np.info, report, true) : '');
    const j = joinedWords(t, mine, plan, spare(result.design.units));
    return said + (j ? ' ' + j : '');
  }
  /** A dome dragged in the plan: it goes by (dx, dy); it and every dome it leaves or reaches are written again, in one undo step. */
  async function moveDome(job, dx, dy) {
    const stored = storedDomes(), x = stored.find((q) => q.id === job);
    if (!x) return { refused: true, message: t('dome.bim.none') };
    let plan;
    try { plan = planFor(stored, { ...withResult(x), at: [x.at[0] + dx, x.at[1] + dy] }); } catch (err) { return { refused: true, message: t('dome.join18.notmoved', { name: x.name }) + ' ' + String((err && err.message) || err) }; }
    const mine = plan.find((q) => q.id === job);
    for (const q of plan) { const before = stored.find((s) => s.id === q.id); q.was = before ? before.at : null; }
    const hidden = skinHidden;
    await api.model.write(t('dome.join18.move.label', { name: x.name }), (w) => { writePlan(w, plan, null); return true; });
    if (hidden) await hideSkin(job, true);
    const j = joinedWords(t, mine, plan, spare(mine.result.design.units));
    return { message: t('dome.join18.moved', { name: x.name }) + ' ' + (j || t('dome.join18.alone')) };
  }
  /** 0.12.1 DOME.27: the stem wall pieces of each dome in the model: Map job → [{ id, guid, key }] (only domes that have some). */
  function stemRowsOf() {
    const list = api.model.read((w) => [...domeRows(w).entries()].map(([job, rows]) => [job, rows.filter((r) => r.wallKind === STEM_KIND).map((r) => ({ id: r.id, guid: r.guid, key: r.key }))]).filter((e) => e[1].length));
    return new Map(list || []);
  }
  /** What to say before the walls with these GlobalIds are deleted, if any of them is a piece of a dome's stem wall; else null. */
  function stemDeleteAsk(guids) {
    const set = new Set(guids || []), hits = [], stems = stemRowsOf();
    if (!stems.size) return null;
    let hosted = [];
    try { hosted = api.model.read((w) => hostedOpenings(w)) || []; } catch { hosted = []; }
    for (const [job, rows] of stems) {
      const gone = rows.filter((r) => set.has(r.guid));
      if (!gone.length) continue;
      const keys = new Set(gone.map((r) => r.key)), inIt = hosted.filter((h) => h.wall && h.wall.job === job && keys.has(h.wall.key)).length;
      hits.push({ job, whole: gone.length === rows.length, n: gone.length, of: rows.length, inIt, name: (storedDomes().find((x) => x.id === job) || {}).name || '' });
    }
    if (!hits.length) return null;
    const h = hits[0], doors = h.inIt ? t('dome.stem.del.doors', { n: h.inIt }) : '';
    return h.whole
      ? { title: t('dome.stem.del.title'), lines: [t('dome.stem.del.whole', { n: h.of, name: h.name }), doors, t('dome.stem.del.back')].filter(Boolean), yes: t('dome.stem.del.yes') }
      : { title: t('dome.stem.del.title.part'), lines: [t('dome.stem.del.part', { n: h.n, of: h.of, name: h.name }), doors, t('dome.stem.del.back')].filter(Boolean), yes: t('dome.stem.del.yes') };
  }
  /** The doors and windows hosted on this dome's walls, sorted by adopt.js (what the Adopt action and the offer below both read). */
  function adoptable(result) {
    const key = jobKey(result.design.name), d = result.design;
    const list = api.model.read((w) => hostedOpenings(w));
    return classifyHosted(list, { job: key, at: result.at || [0, 0], radius: Math.max(d.diameter || 0, d.plan === 'oval' ? d.width || 0 : 0) / 2 + 1000, adopted: (d.openings || []).map((o) => o.adopted).filter(Boolean) });
  }
  // 0.12.1 DOME.27: a door or window put in the stem wall with BimCraft's own tools is OFFERED the arch at once (the same adoption as the "Adopt doors and windows" button): the model is looked at
  // only while a dome with a stem wall of BimCraft's walls is in the model, and each door or window is offered once.
  {
    const offered = new Set();
    let pending = null, shownOn = null;   // the offer still open, and the panel it is on (the dome tab can be mounted again: it is put on the new panel)
    const look = () => {
      const panel = typeof window !== 'undefined' && window.ccDome && window.ccDome.panel;
      if (!panel || typeof panel.offer !== 'function' || (typeof document !== 'undefined' && document.hidden)) return;
      if (pending && shownOn !== panel) { shownOn = panel; panel.offer(pending); }
      let stems = 0; try { stems = stemRowsOf().size; } catch { return; }   // nothing to look at unless a dome with a stem wall of BimCraft's walls is in the model
      if (!stems) return;
      let result = null; try { result = panel.result(); } catch { return; }
      if (!result) return;
      let c = null; try { c = adoptable(result); } catch { return; }
      const fresh = c.adopt.filter((o) => o.adopted && !offered.has(o.adopted));
      if (!fresh.length) return;
      for (const o of fresh) offered.add(o.adopted);
      const n = fresh.length;
      pending = {
        text: t('dome.stem.offer', { n: n === 1 ? t('dome.stem.offer.one') : t('dome.stem.offer.many', { n }), them: n === 1 ? t('dome.stem.offer.them.one') : t('dome.stem.offer.them.many') }),
        label: t('dome.stem.offer.yes'),
        dismiss: () => { pending = null; },
        run: async (r) => {
          pending = null;
          const d = r.design, again = adoptable(r), patch = { openings: [...(d.openings || []), ...again.adopt] };
          if (!again.adopt.length) return t('dome.bim.adopt.none');
          if (!(d.frameWidth > 0) && !(d.frameExtra > 0)) Object.assign(patch, ARCH_FRAME_START);
          (window.ccDome && window.ccDome.panel ? window.ccDome.panel : panel).set(patch);   // the panel there is NOW (the tab may have been mounted again since the offer was made)
          return t('dome.bim.adopt.done', { n: again.adopt.length, frame: Math.round(patch.frameWidth || d.frameWidth || 0) });
        },
      };
      shownOn = panel; panel.offer(pending);
    };
    if (typeof setInterval === 'function') { const timer = setInterval(look, 1500); if (typeof api.onDeactivate === 'function') api.onDeactivate(() => clearInterval(timer)); }
  }
  // the plan's own picking and dragging (BimCraft's plan-group hook, api.planGroups)
  if (api.planGroups && typeof api.planGroups.provide === 'function') {
    const shapes = new Map();
    const shapeOf = (x) => { let s = shapes.get(x.inputKey); if (!s) { const r = designOf(x); s = { result: r, loops: footprint(r) }; shapes.set(x.inputKey, s); } return s; };
    api.planGroups.provide({
      id: 'dome',
      groups(storey) {
        try {
          const here = storedDomes().filter((x) => x.storey === storey), stem = stemRowsOf();
          // 0.12.1 DOME.27: the stem wall is its own group, listed BEFORE its dome: a click on one of its pieces picks the whole stem wall, a second click one piece; the rest of the dome picks the dome
          const stems = here.filter((x) => stem.has(x.id)).map((x) => ({ key: x.id + ':stem', name: t('dome.stem.groupname', { name: x.name }), loops: [], ids: stem.get(x.id).map((r) => r.id) }));
          return [...stems, ...here.map((x) => ({ key: x.id, name: x.name, loops: shapeOf(x).loops.map((l) => l.map((p) => [p[0] + x.at[0], p[1] + x.at[1]])), ids: x.ids }))];
        } catch (e) { console.warn(e); return []; }
      },
      /** 0.12.1 DOME.27: asked before BimCraft deletes walls: the dome's stem wall (or a piece of it) is not taken out without the person saying yes. null = nothing to ask. */
      guardDelete(guids) { return stemDeleteAsk(guids); },
      preview(job0, dx, dy) {
        const job = job0.replace(/:stem$/, ''), all = storedDomes(), x = all.find((q) => q.id === job);
        if (!x) return null;
        const me = shapeOf(x).result, at = [x.at[0] + dx, x.at[1] + dy], joins = [], near = [];
        const no = (why, other) => ({ bad: true, note: wordWhy(t, { code: why.code, vars: { other, ...why.vars, name: why.vars.name || x.name } }) });
        for (const o of all) {
          if (o.id === job) continue;
          const them = shapeOf(o).result, r = relate(me, them, o.at[0] - at[0], o.at[1] - at[1], o.z - x.z);
          if (r.state === 'refused') return no({ code: r.code, vars: { name: x.name, other: o.name, lap: Math.round(r.lap), need: Math.round(r.need) } }, o.name);
          if (r.state !== 'joined') continue;
          const bad = joinRefusal(me) || joinRefusal(them);
          if (bad) return no({ code: bad.code, vars: { name: x.name } }, o.name);
          // the openings and porches of the other dome against this one (against every dome it meets is checked at the drop)
          const theirs = frontRefusal(them, [{ result: me, dx: at[0] - o.at[0], dy: at[1] - o.at[1], name: x.name }]);
          if (theirs) return no({ code: theirs.code, vars: { ...theirs.vars, other: theirs.vars.name, name: o.name } }, x.name);
          near.push({ result: them, dx: o.at[0] - at[0], dy: o.at[1] - at[1], name: o.name });
          joins.push(o.name);
        }
        const mineWhy = frontRefusal(me, near);
        if (mineWhy) return no({ code: mineWhy.code, vars: { ...mineWhy.vars, other: mineWhy.vars.name, name: x.name } }, joins[0]);
        return { note: joins.length ? t('dome.join18.preview.joins', { list: joins.join(', ') }) : t('dome.join18.preview.alone') };
      },
      move: (job, dx, dy) => moveDome(String(job).replace(/:stem$/, ''), dx, dy),   // a drag on the stem wall moves its dome
    });
  }
  /** The dome the person has picked in the model (any of its elements), else the only dome there is. */
  function pickedDome() {
    const all = storedDomes();
    const sel = new Set((api.model.selection ? api.model.selection() : []).map(Number));
    return all.find((x) => x.ids.some((id) => sel.has(Number(id)))) || (all.length === 1 ? all[0] : null);
  }
  // 0.12 DOME.11 "Keep in step": a dome already in the model follows later changes of the panel (keepstep.js). The cap: only a plain-sized list (CAP elements) AND only while the last placement took
  // under MAXMS (measured here, in the page: a 17-element dome takes about 2 to 3 s through the Draw module), else it stays as placed and the status line says so.
  const CAP = 40, MAXMS = 6000;
  let lastMs = 0;
  const keeper = keepInStep({
    exists: (result) => { try { return api.model.read((w) => elementsOf(w, jobKey(result.design.name)).length) > 0; } catch { return false; } },
    allowed: (result) => (result.built.elements.length > CAP ? 'many' : lastMs > MAXMS ? 'slow' : true),
    replace: async (result) => { const t0 = Date.now(); const m = await placeDome(result); lastMs = Date.now() - t0; return m; },
    onSkip: (result, why) => { say(api, t('dome.keep.paused.' + why, { n: result.built.elements.length, cap: CAP })); },
    onDone: (msg) => { say(api, t('dome.keep.done', { what: msg })); },
    onError: (e) => { say(api, t('dome.keep.failed', { why: String((e && e.message) || e) })); },
  });
  // 0.12.1 DOME.13: what the BimCraft objects choice did, in words (how many are BimCraft's own, what stayed the generator's and why, how many edited ones were kept)
  // Place in plain words: how many of the design's elements went in, how many of those are the dome's own and how many are BimCraft's own objects (a floor, a raised area, a ramp, a flight of steps
  // each count as ONE object but stand for all the design's elements they replace), and how many of the design had nothing to draw.
  const placedSaid = (n, designed, report, np, lv) => {
    const bim = (report.native || 0) + (report.kept || 0), dome = Math.max(0, n - (report.nativeCovered || 0));
    let s = bim ? t('dome.bim.placed.split', { n, level: lv.name || '', dome, bim, objects: report.objects || n }) : t('dome.bim.placed', { n, level: lv.name || '' });
    if (n < designed) s += ' ' + t('dome.bim.placed.empty', { n: designed - n, total: designed });
    if (report.doorsKept) s += ' ' + t('dome.bim.doors.kept', { n: report.doorsKept });
    if (report.doorsLost) s += ' ' + t('dome.bim.doors.lost', { n: report.doorsLost });
    return s;
  };
  const nativeSaid = (info, report, fromPlace) => {
    const parts = [];
    const bits = [[info.floors, 'floors'], [info.raised, 'raised'], [info.ramps, 'ramps'], [info.steps, 'steps']].filter((x) => x[0] > 0);
    if (bits.length) parts.push(t('dome.bim.native.made', { list: bits.map((x) => t('dome.bim.native.n.' + x[1], { n: x[0] })).join(', ') }));
    const why = [...new Set(info.kept.map((k) => k.why))];
    if (why.length) parts.push(t('dome.bim.native.own', { list: info.kept.map((k) => k.name).join(', '), why: why.map((x) => t('dome.bim.native.why.' + x)).join('; ') }));
    if (report.kept) parts.push(t('dome.bim.native.kept', { n: report.kept }));
    return parts.join(' ');
  };
  // 0.12 DOME.11: what the stem walls choice did, in words (arcs, how far from the true curve, which openings were left for the person)
  const stemSaid = (result, info) => {
    if (!info.ok) return t('dome.bim.stem.no.' + info.reason);
    const st = result.design.stem, ops = (result.design.openings || []).map((o, i) => ({ o, n: i + 1 })).filter((x) => x.o.sill < st);
    const left = ops.filter((x) => !result.built.elements.some((e) => e.fills === x.n)).length;
    return t('dome.bim.stem.done', { n: info.count, arcs: info.arcs, lines: info.straights, gap: info.maxGap > 0.05 ? info.maxGap.toFixed(1) : '0' }) + (left ? ' ' + t('dome.bim.stem.left', { n: left }) : '');
  };
  // 0.12 DOME.11: the dome's skin (foam and membrane, this dome only) hidden through BimCraft's own Hide (api.model.setVisible); not written to the file
  let skinHidden = false;
  const canHide = typeof api.model.setVisible === 'function' && typeof api.model.read === 'function';
  async function hideSkin(key, hide) {
    const guids = api.model.read((w) => { const cov = new Set(ids_(w.api, w.mid, 'IFCCOVERING')); return elementsOf(w, key).filter((id) => cov.has(id)).map((id) => w.guidOf(id)).filter(Boolean); });
    if (guids.length) api.model.setVisible(guids, !hide);
    return guids.length;
  }
  // 0.12.1 DOME.19: the placement tool picks on the model's own plan (api.planPick). The points come in the level's plan millimetres; the tool works in the dome's own axes, round the
  // place the dome stands at. Adding the opening places the dome again, so that it is there to see.
  const planPlace = api.planPick && typeof api.planPick.start === 'function' ? {
    ready(result) {
      let placed = null; try { placed = api.model.read((w) => [...domeRows(w).keys()]); } catch { return t('dome.place.model.nomodel'); }
      if (!placed.includes(jobKey(result.design.name))) return t('dome.place.model.notplaced');
      return '';
    },
    /**
     * 0.12 DOME.26: the floor of the dome the model's plan being worked on is: { level: n (0 = the dome's own floor), guid?, why? } or null (no plan shown). The plan's level is compared with the
     * level the dome stands on and the heights of the dome's floors (1 mm); a level that is none of them gives the ground with `why: 'nofloor'`.
     */
    level(result) {
      let cur = null, base = 0;
      try { cur = api.planPick.current ? api.planPick.current() : null; base = level(result && result.design && result.design.name).elevation || 0; } catch { return null; }
      if (!cur) return null;
      const h = cur.elevation - base;
      if (Math.abs(h) <= 1) return { level: 0, guid: cur.guid };
      const n = ((result && result.design && result.design.floors) || []).findIndex((f) => Math.abs(f.level - h) <= 1);
      return n >= 0 ? { level: n + 1, guid: cur.guid } : { level: 0, why: 'nofloor' };
    },
    start(tool) {
      const at = () => tool.result().at || [0, 0], local = (p) => [p[0] - at()[0], p[1] - at()[1]], world = (q) => [q[0] + at()[0], q[1] + at()[1]];
      let storey; try { storey = level(tool.result().design && tool.result().design.name).guid; } catch { return null; }
      try { const L = planPlace.level(tool.result()); if (L && L.guid) storey = L.guid; } catch { /* the dome's own level */ }   // the plan stays on the floor being worked on
      return api.planPick.start({
        storey, move: (p) => tool.move(local(p)), click: (p) => tool.click(local(p)), typed: (text) => tool.typed(text), cancel: () => tool.cancel(),
        outline: () => { const x = tool.outline(); return { lines: x.plan.map((l) => ({ ...l, pts: l.pts.map(world) })), at: x.at ? world(x.at) : null, hud: x.hud, status: x.how ? tool.title() + '. ' + x.how : '' }; },
      });
    },
    async update(done) {
      const panel = typeof window !== 'undefined' && window.ccDome && window.ccDome.panel;
      if (!panel) return;
      try { const result = panel.result(); keeper.mark(result); say(api, done + ' ' + await placeDome(result)); }
      catch (err) { say(api, t('dome.keep.failed', { why: String((err && err.message) || err) })); }
    },
  } : null;
  return {
    planPlace,
    id: 'bimcraft',
    /** 0.12 FX.573: the level (guid) the next new dome goes on: the lowest level of the building New building > Add to this model just made. */
    useLevel(guid) { target = guid ? String(guid) : null; },
    // 0.12 DOME.22: for the Design checks tab. null = no model is open
    domeInModel() {
      try {
        const jobs = api.model.read((w) => [...domeRows(w).keys()]);   // read() hands back plain data only
        return { any: jobs.length > 0, has: (name) => jobs.includes(jobKey(name)) };
      } catch { return null; }
    },
    /** 0.12 DOME.31: every dome placed in the model, by name, with its shell elements (the buildings the Design checks say are of a kind codes do not cover). */
    domesPlaced() {
      try {
        return api.model.read((w) => [...domeRows(w).entries()].map(([job, rows]) => {
          const shell = rows.filter((x) => x.group === 'shell');
          return { name: String(job).replace(/^dome\|/, ''), guids: (shell.length ? shell : rows).map((x) => x.guid) };
        }));
      } catch { return []; }
    },
    /** The elements a finding is about: those of opening n where the dome has them, else its shell. */
    domeGuids(name, n = null) {
      try {
        return api.model.read((w) => {
          const rows = domeRows(w).get(jobKey(name)) || [], of = n ? rows.filter((x) => x.opening === n) : [];
          const shell = rows.filter((x) => x.group === 'shell');
          return (of.length ? of : shell.length ? shell : rows).map((x) => x.guid);
        });
      } catch { return []; }
    },
    notes: [t('dome.bim.note'), t('dome.bim.doornote'), t('dome.bim.skinnote'), t('dome.bim.nativenote')],
    options: [{ id: 'nativeParts', on: true, label: t('dome.bim.native'), title: t('dome.bim.native.help') }, { id: 'replaceEdits', label: t('dome.bim.replaceedits'), title: t('dome.bim.replaceedits.help') },
      { id: 'stemWalls', label: t('dome.bim.stemwalls'), title: t('dome.bim.stemwalls.help') }, { id: 'keep', label: t('dome.keep.label'), title: t('dome.keep.help') }],
    onResult: (result, info) => keeper.push(result, info, !!(result.hostOptions && result.hostOptions.keep)),
    actions: [
      { id: 'place', label: t('dome.bim.place'), async run(result) { keeper.mark(result); return placeDome(result); } },
      // 0.12 DOME.18: another dome, with its own name and its own design, put clear of the ones there: drag it in the plan to join it
      { id: 'place-new', label: t('dome.join18.new'), async run(result) {
        const panel = typeof window !== 'undefined' && window.ccDome && window.ccDome.panel;
        if (!panel) return t('dome.bim.adopt.nopanel');
        const stored = storedDomes();
        let r = result;
        const name = freeName(result.design.name, stored.map((x) => x.name));
        const at = roomBeside(result, stored.map(withResult));
        if (name !== result.design.name || at) { panel.set({ name, ...(at ? { atX: at[0], atY: at[1] } : {}) }); r = panel.result(); r.hostOptions = result.hostOptions; }
        keeper.mark(r);
        return placeDome(r);
      } },
      // 0.12 DOME.18: the design of the picked dome back in the boxes, to change it and place it again
      { id: 'open', label: t('dome.join18.open'), async run() {
        const panel = typeof window !== 'undefined' && window.ccDome && window.ccDome.panel;
        const x = pickedDome();
        if (!x) return storedDomes().length ? t('dome.join18.pick') : t('dome.join18.nostored');
        if (!panel || typeof panel.load !== 'function') return t('dome.bim.adopt.nopanel');
        panel.load({ ...x.input, name: x.name, atX: x.at[0], atY: x.at[1] }, x.spec);
        return t('dome.join18.opened', { name: x.name });
      } },
      { id: 'remove', label: t('dome.bim.remove'), async run(result) {
        const key = jobKey(result.design.name);
        // 0.12 DOME.18: the domes this one was joined to are written whole again in the same undo step
        const stored = storedDomes(), going = stored.find((x) => x.id === key) || null;
        let back = [];
        if (going && going.joined.length) {
          const p = planDomes(stored.filter((x) => x.id !== key).map(withResult), new Set(going.joined), null);
          if (!p.ok) throw new Error(wordWhy(t, p.why));
          back = p.plan.map((x) => ({ ...x, was: x.at }));
        }
        const r = await api.model.write(t('dome.bim.remove.label'), (w) => { const info = {}, n = dropJob(w, key, info); if (back.length) writePlan(w, back, null); return { n, doors: info.doors || 0, edited: info.edited || 0, bim: info.bim || 0, children: info.children || 0 }; });
        let n = (r.value && r.value.n) || 0, doors = (r.value && r.value.doors) || 0; const edited = (r.value && r.value.edited) || 0; let bim = (r.value && r.value.bim) || 0; const kids = (r.value && r.value.children) || 0;
        // 0.12 (hosts-finish): a write made while BimCraft is still reloading can be lost to that reload (seen in a full browser run: "Removed 6 elements" and the six still in the model).
        // Read back once the model is open again and, if any of this dome's elements are left, drop them again. It stays one honest answer: the count is what really went.
        for (let k = 0; k < 3 && n && typeof api.model.read === 'function'; k++) {
          let left = null;
          for (let j = 0; j < 12 && left === null; j++) { await new Promise((res) => setTimeout(res, j ? 500 : 800)); try { left = await api.model.read((w) => elementsOf(w, key).length); } catch { left = null; } }
          if (!left) break;
          const again = await api.model.write(t('dome.bim.remove.label'), (w) => { const info = {}, m = dropJob(w, key, info); return { n: m, doors: info.doors || 0, bim: info.bim || 0 }; });
          bim = Math.max(bim, (again.value && again.value.bim) || 0); n = Math.max(n, (again.value && again.value.n) || 0); doors += (again.value && again.value.doors) || 0;
        }
        skinHidden = false;
        // doors and windows a person put on the stem walls with BimCraft's tools are taken out with the walls (BimCraft's own delete): said here
        return n ? (back.length ? t('dome.join18.restored', { list: back.map((x) => x.name).join(', ') }) + ' ' : '') + (bim ? t('dome.bim.removed.split', { n, dome: Math.max(0, n - bim), bim }) + (kids ? ' ' + t('dome.bim.removed.kids', { n: kids }) : '') : t('dome.bim.removed', { n })) + (doors ? ' ' + t('dome.bim.removed.doors', { n: doors }) : '') + (edited ? ' ' + t('dome.bim.removed.edited', { n: edited }) : '') : t('dome.bim.none');
      } },
      // 0.12.1 DOME.13: doors and windows drawn on the stem walls with BimCraft's own tools become openings of the shell (arched head, frame); those inside the shell are only counted
      { id: 'adopt', label: t('dome.bim.adopt'), async run(result) {
        const d = result.design, c = adoptable(result);
        const tail = (c.flat || c.inside ? ' ' + t('dome.bim.adopt.left', { flat: c.flat, inside: c.inside }) : '') + (c.already ? ' ' + t('dome.bim.adopt.already', { n: c.already }) : '');
        if (!c.adopt.length) return t('dome.bim.adopt.none') + tail;
        const panel = typeof window !== 'undefined' && window.ccDome && window.ccDome.panel;
        if (!panel) return t('dome.bim.adopt.nopanel');
        const patch = { openings: [...(d.openings || []), ...c.adopt] };
        if (!(d.frameWidth > 0) && !(d.frameExtra > 0)) Object.assign(patch, ARCH_FRAME_START);
        panel.set(patch);
        return t('dome.bim.adopt.done', { n: c.adopt.length, frame: Math.round(patch.frameWidth || d.frameWidth || 0) }) + tail;
      } },
      ...(canHide ? [
        { id: 'skin-hide', label: t('dome.bim.skin.hide'), async run(result) { const n = await hideSkin(jobKey(result.design.name), true); skinHidden = n > 0; return n ? t('dome.bim.skin.hidden', { n }) : t('dome.bim.none'); } },
        { id: 'skin-show', label: t('dome.bim.skin.show'), async run(result) { const n = await hideSkin(jobKey(result.design.name), false); skinHidden = false; return n ? t('dome.bim.skin.shown', { n }) : t('dome.bim.none'); } },
      ] : []),
      // 0.12 DOME.7 (hosts-finish): from outside, the first thing under the pointer is the 1 mm form membrane. This picks the concrete shell (the roof) by its own rows, the same pick a click makes.
      { id: 'pick-shell', label: t('dome.bim.pickshell'), async run(result) {
        const key = jobKey(result.design.name);
        const ids = api.model.read((w) => { const roofs = new Set(ids_(w.api, w.mid, 'IFCROOF')); return elementsOf(w, key).filter((id) => roofs.has(id)); });
        if (!ids.length) return t('dome.bim.none');
        api.model.select(ids);
        return t('dome.bim.pickedshell');
      } },
    ],
  };
}

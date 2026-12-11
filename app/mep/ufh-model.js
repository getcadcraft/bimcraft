/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/ufh-model.js — underfloor heating loops in the model (FX.889). No DOM: bin/test-bimcraft.mjs --mep runs it. Plan mm in the level's own axes.
 *
 * A LOOP is one element, never a run of segments and elbows: IfcPipeSegment .FLEXIBLESEGMENT. (IFC2X3 IfcFlowSegment), ObjectType
 * "Underfloor heating loop", its body one IfcSweptDiskSolid along the whole pipe (IFC4: an IfcIndexedPolyCurve with true arcs; IFC2X3: a
 * polyline, the arcs as chords), two ports connected to the manifold's flow-n and return-n, in the manifold's system, with
 * CadCraft_UfhLoop (what it was made from), Pset_PipeSegmentTypeCommon and Qto_PipeSegmentBaseQuantities.
 *
 *   UFH_SIZES · ufhDefaults(units) · pipeOfSize(key) → { od, wall }
 *   ufhAreas(w, manifoldGuid) → { mf, areas: [{ key, guid, name, area, at, poly, holes, loops }], free: [n…], outlets, piped }
 *   planUnderfloor(w, { manifold, areas: [key], outlines: [[[x,y]…]], spacing, clearance, size, radius, maxLength, z, pattern })
 *       → { loops, outlets, change, storey, settings }    throws { key, fill } (mep.ufh.err.*) and changes nothing
 *   placeLoops(plan) → op (the outlet count and every loop: ONE undo step)
 *   readLoops(w) · removeLoops(guids) → op · loopSchedule(w) → rows
 * No heat output, flow, pressure drop or balancing is worked out, and no standard is checked: the settings are the person's own.
 */
import { op } from '../model-ops.js';
import { mergeJournals } from '../model-ui.js';
import { ids, val } from '../ifc-util.js';
import { round } from '../model-write.js';
import { t as tr } from '../i18n.js';
import { storeyLoops, readDerived } from '../model-slabs.js';
import { loopAt, labelPoint } from '../model-rooms.js';
import { wallOutlines } from '../model-walls.js';
import { readOpenings } from '../model-openings.js';
import { readColumns } from '../model-columns.js';
import { readLevels } from '../model-levels.js';
import { readShafts, shaftRange } from '../slab-openings.js';
import { separatorLines } from '../room-bounds.js';
import { readRuns, runVertices, regenMep, systemForKey, assignToSystem, PIPE_SYSTEMS } from '../mep-model.js';
import { readEquipment, portsAt, writePorts, portsOfElement, changeEquipment, buildEquipment, equipmentValues } from './equipment.js';
import { pipeSize } from './pipes.js';
import { planUfh, filletPath, bendsOf, roomArea, inPoly } from './ufh-geom.js';
import './equip-more.js';

export const UFH_PSET = 'CadCraft_UfhLoop';
const OBJECT_TYPE = 'Underfloor heating loop';   // i18n-ignore: IFC ObjectType (file content)
const MAX_OUTLETS = 12;
const D2R = Math.PI / 180;
const refuse = (key, fill) => { throw Object.assign(new Error(key), { key, fill }); };

/** Pipe sizes offered: plain outside diameter × wall in mm, and the PEX (copper tube sizes, SDR 9) rows of mep/tables.js. */
export const UFH_SIZES = ['16x2', '17x2', '20x2', 'pex-3/8', 'pex-1/2', 'pex-3/4'];
export function pipeOfSize(key) {
  const m = /^(\d+)x(\d+(?:\.\d+)?)$/.exec(String(key));
  if (m) return { od: Number(m[1]), wall: Number(m[2]) };
  const p = pipeSize('pex', 'SDR9', String(key).slice(4));
  return p ? { od: p.od * 25.4, wall: p.wall * 25.4 } : null;
}
export const sizeText = (key) => (String(key).startsWith('pex-') ? 'PEX ' + String(key).slice(4) + '"' : String(key).replace('x', ' × ') + ' mm');   // i18n-ignore: size marks
/** The defaults, editable in the manifold's Properties (and the help lists them). Bend radius: 5 × the outside diameter. */
export function ufhDefaults(units = 'mm') {
  const imperial = units !== 'mm' && units !== 'm' && units !== 'cm';
  const size = imperial ? 'pex-1/2' : '16x2';
  return { size, spacing: imperial ? 203.2 : 200, clearance: imperial ? 101.6 : 100, radius: Math.round(pipeOfSize(size).od * 5 * 10) / 10, maxLength: imperial ? 91440 : 100000, z: imperial ? 38.1 : 40, pattern: 'meander' };
}

// ---------------------------------------------------------------------------------------------------------------- reading
const readJson = (s, d) => { try { return JSON.parse(String(s || '')) ?? d; } catch (e) { return d; } };
const okPoints = (p) => Array.isArray(p) && p.length >= 2 && p.length <= 20000 && p.every((q) => Array.isArray(q) && q.length === 3 && q.every((x) => Number.isFinite(x) && Math.abs(x) < 1e8));
export function readLoops(w) {
  let list = [];
  try { list = ids(w.api, w.mid, w.v4 ? 'IFCPIPESEGMENT' : 'IFCFLOWSEGMENT'); } catch (e) { return []; }
  const out = [];
  let so = null;
  for (const id of list) {
    const ps = w.readPset(id, UFH_PSET);
    if (!ps) continue;
    const points = readJson(ps.PointsMm, null);
    if (!okPoints(points)) continue;
    so ||= w.storeyOf();
    const n = (k) => Number(ps[k]) || 0;
    out.push({ id, guid: val(w.api.GetLine(w.mid, id, false).GlobalId), storey: so.get(id) ?? null, points, manifold: String(ps.Manifold || ''), outlet: n('Outlet'), number: n('Number'),
      room: String(ps.Room || ''), roomName: String(ps.RoomName || ''), area: n('AreaM2'), spacing: n('SpacingMm'), size: String(ps.PipeSize || ''), radius: n('BendRadiusMm'), length: n('LengthMm'),
      clearance: n('ClearanceMm'), maxLength: n('MaxLengthMm'), pattern: String(ps.Pattern || ''), covered: n('CoveredShare') });
  }
  return out.sort((a, b) => a.manifold.localeCompare(b.manifold) || a.outlet - b.outlet);
}
/** The outlets of a manifold that have something on them (a pipe run or a loop). */
function usedOutlets(w, guid) {
  const used = new Set();
  for (const r of readRuns(w)) for (const e of r.ends || []) { const m = e && e.eq === guid && /^(?:flow|return)-(\d+)$/.exec(e.port); if (m) used.add(Number(m[1])); }
  for (const l of readLoops(w)) if (l.manifold === guid) used.add(l.outlet);
  return used;
}
const manifoldOf = (w, guid) => readEquipment(w).find((e) => e.guid === guid && e.kind === 'manifold') || refuse('mep.err.none');

export function ufhAreas(w, guid) {
  const mf = manifoldOf(w, guid);
  const rooms = storeyLoops(w, mf.storey).rooms;
  const spaces = readDerived(w).spaces.filter((s) => s.storey === mf.storey);
  const loops = readLoops(w).filter((l) => l.storey === mf.storey);
  const areas = [], named = new Set();
  const add = (key, spaceGuid, name, room) => areas.push({ key, guid: spaceGuid, name, poly: room.poly, holes: room.holes || [], area: roomArea(room), at: labelPoint(room.poly),
    loops: loops.filter((l) => { const m = l.points[Math.floor(l.points.length / 2)]; return (spaceGuid && l.room === spaceGuid) || (inPoly(m[0], m[1], room.poly) && !(room.holes || []).some((h) => inPoly(m[0], m[1], h))); }).length });
  for (const s of spaces) {
    const room = loopAt(rooms, s.seed);
    if (!room || named.has(room)) continue;
    named.add(room);
    add('s:' + s.guid, s.guid, [s.number, s.name].filter(Boolean).join(' '), room);
  }
  let n = 0;
  for (const room of rooms) if (!named.has(room) && roomArea(room) > 5e5) { n++; add('a:' + Math.round(room.centroid[0]) + ',' + Math.round(room.centroid[1]), '', tr('mep.ufh.area', { n }), room); }
  const outlets = Number(mf.values.outlets), used = usedOutlets(w, guid);
  return { mf, areas, outlets, piped: used.size > 0, free: Array.from({ length: outlets }, (_, i) => i + 1).filter((i) => !used.has(i)) };
}

/** Columns, shafts and openings in the floor of this level, as plan outlines; doorways and room separators as passages. */
function levelThings(w, storey, walls, clearance) {
  const levels = readLevels(w), here = levels.find((l) => l.id === storey);
  const obstacles = [];
  for (const c of readColumns(w, storey)) {
    const a = (c.angle || 0) * D2R, cos = Math.cos(a), sin = Math.sin(a), hw = c.width / 2, hd = (c.shape === 'round' ? c.width : c.depth) / 2;
    obstacles.push([[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([x, y]) => [c.at[0] + x * cos - y * sin, c.at[1] + x * sin + y * cos]));
  }
  for (const s of readShafts(w)) {
    if (s.points.length < 3) continue;
    if (s.kind === 'shaft') { const r = shaftRange(s, levels); if (!r || !here || here.elevation < r[0] - 1 || here.elevation > r[1] + 1) continue; }
    else if (s.storey !== here?.guid) continue;
    obstacles.push(s.points.map((q) => [q[0], q[1]]));
  }
  const strip = (a, b, from, to, half) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n = [-u[1], u[0]];
    const P = (x, y) => [a[0] + u[0] * x + n[0] * y, a[1] + u[1] * x + n[1] * y];
    return [P(from, -half), P(to, -half), P(to, half), P(from, half)];
  };
  const byId = new Map(walls.map((x) => [x.id, x]));
  const passages = [];
  for (const o of readOpenings(w, storey)) {
    const wall = byId.get(o.wall);
    if (o.kind !== 'door' || !wall || wall.bulge || o.width < 300) continue;
    passages.push(strip(wall.a, wall.b, o.offset + 50, o.offset + o.width - 50, wall.t / 2 + clearance + 150));
  }
  for (const [a, b] of separatorLines(w, storey) || []) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L > 2 * clearance + 200) passages.push(strip(a, b, clearance, L - clearance, clearance + 150));
  }
  return { obstacles, passages };
}

// ---------------------------------------------------------------------------------------------------------------- planning
export function planUnderfloor(w, o) {
  const A = ufhAreas(w, o.manifold), { mf } = A, storey = mf.storey;
  const pipe = pipeOfSize(o.size);
  if (!pipe) refuse('mep.ufh.err.size');
  const settings = { size: o.size, spacing: Number(o.spacing), clearance: Number(o.clearance), radius: Number(o.radius), maxLength: Number(o.maxLength), z: Number.isFinite(o.z) ? o.z : 40, pattern: o.pattern === 'spiral' ? 'spiral' : 'meander' };
  const chosen = (o.areas || []).map((k) => A.areas.find((x) => x.key === k)).filter(Boolean);
  const again = chosen.find((x) => x.loops);
  if (again) refuse('mep.ufh.err.has', { room: again.name });
  const drawn = (o.outlines || []).filter((p) => p.length >= 3).map((p, i) => ({ guid: '', name: tr('mep.ufh.outline', { n: i + 1 }), poly: p, holes: [] }));
  const targets = [...chosen, ...drawn];
  if (!targets.length) refuse('mep.ufh.err.norooms');

  // the manifold's own plan axes: u along the bars, v out from the wall
  const a = (mf.rot || 0) * D2R, c = Math.cos(a), s = Math.sin(a);
  const local = (p) => [(p[0] - mf.x) * c + (p[1] - mf.y) * s, -(p[0] - mf.x) * s + (p[1] - mf.y) * c];
  const world = (q) => [mf.x + q[0] * c - q[1] * s, mf.y + q[0] * s + q[1] * c];
  const L = storeyLoops(w, storey);
  const walls = L.walls;
  const things = levelThings(w, storey, walls, settings.clearance);
  const poly = (p) => p.map(local), room = (r) => ({ poly: poly(r.poly), holes: (r.holes || []).map(poly) });
  const wallPolys = [...wallOutlines(walls.map((x) => ({ key: x.guid, a: x.a, b: x.b, t: x.t, bulge: x.bulge, off: x.joinOff }))).values()];

  // pipes already on the floor of this level, other loops first of all
  const blocked = readLoops(w).filter((l) => l.storey === storey).map((l) => filletPath(l.points, l.radius || 1).pts.map((p) => [...local(p), p[2]]));
  for (const r of readRuns(w)) {
    if (r.storey !== storey || r.kind !== 'pipe' || (r.ends || []).some((e) => e && e.eq === mf.guid)) continue;
    const v = runVertices(r);
    for (let i = 1; i < v.length; i++) if (Math.max(v[i - 1][2], v[i][2]) < 150) blocked.push([v[i - 1], v[i]].map((p) => [...local(p), p[2]]));
  }

  const plan = (count, free) => {
    const values = equipmentValues('manifold', { ...mf.values, outlets: String(count) });
    const eq = { ...mf, values };
    const ports = new Map(portsAt(eq).map((p) => [p.name, p.at]));
    const manifold = { count, width: buildEquipment('manifold', values).built.w, free, ports: Object.fromEntries(free.map((n) => [n, { flow: [...local(ports.get('flow-' + n)), ports.get('flow-' + n)[2]], ret: [...local(ports.get('return-' + n)), ports.get('return-' + n)[2]] }])) };
    const r = planUfh({ rooms: [...L.rooms, ...drawn].map(room), targets: targets.map(room), passages: things.passages.map(poly), obstacles: things.obstacles.map(poly), walls: wallPolys.map(poly), open: !L.rooms.length, blocked, manifold,
      spacing: settings.spacing, clearance: settings.clearance, od: pipe.od, radius: settings.radius, maxLength: settings.maxLength, z: settings.z, pattern: settings.pattern });
    return { loops: r.loops, outlets: count, ports };
  };

  let made;
  try {
    try { made = plan(A.outlets, A.free); }
    catch (e) {
      // a manifold with nothing on its outlets yet gets as many pairs as the loops need (never fewer than it has)
      if (e.key !== 'mep.ufh.err.pairs' || A.piped || A.outlets >= MAX_OUTLETS) throw e;
      const all = plan(MAX_OUTLETS, Array.from({ length: MAX_OUTLETS }, (_, i) => i + 1));
      const n = Math.max(A.outlets, all.loops.length);
      try { made = n === MAX_OUTLETS ? all : plan(n, Array.from({ length: n }, (_, i) => i + 1)); } catch (e2) { made = all; }
    }
  } catch (e) {
    if (!e.key) throw e;
    const name = e.fill && Number.isInteger(e.fill.room) ? targets[e.fill.room]?.name || '' : '';
    const fill = { ...e.fill, room: name, max: MAX_OUTLETS };
    throw Object.assign(new Error(e.key), { key: e.key, fill });
  }

  const start = readLoops(w).filter((l) => l.manifold === mf.guid).reduce((n, l) => Math.max(n, l.number), 0);
  const ordered = made.loops.slice().sort((p, q) => p.outlet - q.outlet);
  const loops = ordered.map((l, i) => {
    const t = targets[l.target];
    const points = l.points.map((q) => [...world(q), q[2]].map((x) => Math.round(x * 1000) / 1000));
    // the ends exactly on the manifold's ports, so that they connect
    points[0] = made.ports.get('flow-' + l.outlet).slice();
    points[points.length - 1] = made.ports.get('return-' + l.outlet).slice();
    return { manifold: mf.guid, outlet: l.outlet, number: start + i + 1, room: t.guid || '', roomName: t.name, area: Math.round(l.area / 1e4) / 100, points, length: Math.round(l.length), covered: Math.round(l.covered * 100) / 100, gap: l.gap, ...settings };
  });
  return { loops, outlets: made.outlets, change: made.outlets !== A.outlets ? { values: { outlets: String(made.outlets) } } : null, storey, system: mf.values.system, settings, manifold: mf.guid };
}

// ---------------------------------------------------------------------------------------------------------------- writing
/** The pipe's center line: true arcs in IFC4, chords in IFC2X3. */
function directrix(w, points, radius) {
  const U = (p) => p.map((x) => round(w.u(x)));
  if (!w.v4) return { curve: w.polyline3(filletPath(points, radius).pts), count: filletPath(points, radius).pts.length };
  const coords = [], segs = [];
  const add = (p) => { coords.push(U(p)); return coords.length; };
  let last = add(points[0]), at = points[0];
  const line = (p) => { if (Math.hypot(p[0] - at[0], p[1] - at[1], p[2] - at[2]) > 0.01) { const i = add(p); segs.push(w.T('IFCLINEINDEX', [last, i])); last = i; at = p; } };
  for (const b of bendsOf(points, radius).bends) {
    line(b.p0);
    const m = add(b.mid), e = add(b.p1);
    segs.push(w.T('IFCARCINDEX', [last, m, e]));
    last = e; at = b.p1;
  }
  line(points[points.length - 1]);
  const list = w.make('IFCCARTESIANPOINTLIST3D', coords, ...(w.x3 ? [null] : []));
  return { curve: w.make('IFCINDEXEDPOLYCURVE', w.H(list), segs, false), count: coords.length };
}
function typeOf(w, name) {
  try { for (const x of ids(w.api, w.mid, 'IFCPIPESEGMENTTYPE')) if (val(w.api.GetLine(w.mid, x, false).Name) === name) return x; } catch (e) { /* none yet */ }
  return w.make('IFCPIPESEGMENTTYPE', w.guid(), w.ownerHistory(), w.L(name), null, null, null, null, null, null, 'FLEXIBLESEGMENT');
}
function writeLoop(w, storey, l, system) {
  const pipe = pipeOfSize(l.size), st = w.api.GetLine(w.mid, storey, false);
  const g = w.gid(l.guid); l.guid = g;
  const name = tr('mep.ufh.loopname', { n: l.number, room: l.roomName });
  const place = w.H(w.placeAt(st.ObjectPlacement.value, 0, 0, 0, 0)), tag = w.L(String(l.number));
  const id = w.v4 ? w.make('IFCPIPESEGMENT', g, w.ownerHistory(), w.L(name), null, w.L(OBJECT_TYPE), place, null, tag, 'FLEXIBLESEGMENT')
    : w.make('IFCFLOWSEGMENT', g, w.ownerHistory(), w.L(name), null, w.L(OBJECT_TYPE), place, null, tag);
  w.noteGuid(g, id);
  w.make('IFCRELCONTAINEDINSPATIALSTRUCTURE', w.guid(), w.ownerHistory(), null, null, [w.H(id)], w.H(storey));
  const body = directrix(w, l.points, l.radius), axis = directrix(w, l.points, l.radius);
  const disk = w.v4 ? w.make('IFCSWEPTDISKSOLID', w.H(body.curve), round(w.u(pipe.od / 2)), null, null, null) : w.make('IFCSWEPTDISKSOLID', w.H(body.curve), round(w.u(pipe.od / 2)), null, 0, body.count - 1);
  w.setShape(id, [w.rep('body', 'Body', 'AdvancedSweptSolid', [disk]), w.rep('axis', 'Axis', 'Curve3D', [axis.curve])]);
  const sys = PIPE_SYSTEMS[system] ? system : 'hhw';
  w.styleItem(disk, w.surfaceStyle('CadCraft MEP pipe ' + sys, PIPE_SYSTEMS[sys].rgb));   // i18n-ignore: surface style name written into the model file
  w.relateType(id, typeOf(w, tr('mep.ufh.type', { size: sizeText(l.size) })));
  w.associateMaterial(id, w.material(tr('mep.ufh.material')));
  const Lm = (k, v) => [k, 'IFCLENGTHMEASURE', round(w.u(v))], Pm = (k, v) => [k, 'IFCPOSITIVELENGTHMEASURE', round(w.u(v))];
  const mm = (k, v) => [k, 'IFCREAL', round(v, 3)];
  w.upsertPset(id, UFH_PSET, [['Manifold', 'IFCLABEL', l.manifold], ['Outlet', 'IFCINTEGER', l.outlet], ['Number', 'IFCINTEGER', l.number], ['Room', 'IFCLABEL', l.room], ['RoomName', 'IFCLABEL', l.roomName],
    mm('AreaM2', l.area), mm('SpacingMm', l.spacing), mm('ClearanceMm', l.clearance), ['PipeSize', 'IFCLABEL', l.size], mm('BendRadiusMm', l.radius), mm('LengthMm', l.length), mm('MaxLengthMm', l.maxLength),
    ['Pattern', 'IFCLABEL', l.pattern], mm('CoveredShare', l.covered), Lm('OuterDiameter', pipe.od), Lm('WallThickness', pipe.wall), ['PointsMm', 'IFCTEXT', JSON.stringify(l.points)]]);
  w.upsertPset(id, 'Pset_PipeSegmentTypeCommon', [Pm('InnerDiameter', pipe.od - 2 * pipe.wall), Pm('OuterDiameter', pipe.od)]);
  w.upsertQto(id, 'Qto_PipeSegmentBaseQuantities', [['Length', 'length', l.length]]);
  const dir = (a, b) => { const d = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], n = Math.hypot(...d) || 1; return d.map((x) => x / n); };
  const P = l.points, end = P[P.length - 1];
  writePorts(w, id, [{ name: 'flow', label: tr('mep.port'), kind: 'pipe', system: sys, direction: 'in', shape: 'round', size: 0, at: P[0], axis: dir(P[0], P[1]) },
    { name: 'return', label: tr('mep.port'), kind: 'pipe', system: sys, direction: 'out', shape: 'round', size: 0, at: end, axis: dir(end, P[P.length - 2]) }]);
  assignToSystem(w, systemForKey(w, 'pipe', sys), [id]);
  return id;
}
export function placeLoops(plan) {
  const loops = plan.loops.map((l) => ({ ...l }));
  const add = op((w) => {
    const mf = manifoldOf(w, plan.manifold);
    const made = loops.map((l) => writeLoop(w, mf.storey, l, plan.system));
    regenMep(w, mf.storey);   // the loops' ports onto the manifold's
    return { id: made[0] ?? null, ids: made };
  });
  if (!plan.change) return add;
  const first = changeEquipment(plan.manifold, plan.change);
  return (ed) => { const a = first(ed), b = add(ed); return { ...b, journal: mergeJournals(a.journal, b.journal) }; };
}
export function removeLoops(guids) {
  return op((w) => {
    const gone = readLoops(w).filter((l) => guids.includes(l.guid));
    const storeys = new Set(gone.map((l) => l.storey));
    if (gone.length) w.dropProduct(gone.flatMap((l) => [l.id, ...portsOfElement(w, l.id)]));
    for (const st of storeys) if (st) regenMep(w, st);
    return { id: null, ids: [] };
  });
}
export function loopSchedule(w) {
  const eqs = new Map(readEquipment(w).filter((e) => e.kind === 'manifold').map((e) => [e.guid, e]));
  return readLoops(w).map((l) => ({ ...l, tag: eqs.get(l.manifold)?.tag || '', found: eqs.has(l.manifold) }));
}

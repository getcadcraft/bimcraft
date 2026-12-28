/* SPDX-License-Identifier: Apache-2.0 */
/**
 * load-takedown-read.js — the gravity load takedown's input read from the open IFC model, its settings kept in the model, and
 * the loads it puts on the frame analysis (MW.573). No DOM; load-takedown.js does the sharing. Plan millimetres are the storey's
 * own, heights absolute.
 *
 *   readTakedownInput(W, api, mid) → { input (for takedown()), levels, names: Map(id → { mark, kind, level (guid of the storey) }),
 *       footings: Map(id → mark), floors: Map(id → { name, level, dead (kN/m²), own }), walls: Map(id → the same for a wall face),
 *       rooms: [{ guid, level, name, use }], otherWalls, curved }
 *   readTakedownSettings(w) → { live: { use: kN/m² }, weights: { guid: kN/m² }, put: [{ case, load }] }
 *   setRoomUse(guid, use) · setUseLoad(use, kN/m² | null) · setWeight(guid, kN/m² | null) → ops (one undo step each)
 *   planFrameLoads(result, read, lengths, fromTop) → { loads: [{ kind: 'dead'|'live', load }], members }
 *   putOnFrame(analysis, planned, previous, caseNames) → { settings, put }     (putting again replaces what it put before)
 *   writePut(analysisJson, putJson) → op
 */
import { ids, val } from './ifc-util.js';
import { op } from './model-ops.js';
import { ModelWriter } from './model-write.js';
import { readLevels } from './model-levels.js';
import { readColumns } from './model-columns.js';
import { readBeams } from './model-beams.js';
import { readWalls, wallHeight } from './model-walls.js';
import { readOpenings } from './model-openings.js';
import { readDrawnFloors } from './model-floors.js';
import { readDerived, storeyLoops } from './model-slabs.js';
import { loopAt } from './model-rooms.js';
import { readFootings } from './model-footings.js';
import { loadBearingOf } from './load-bearing.js';
import { memberSpec } from './struct-types.js';
import { readFrameElements, readAnalysis, ANALYSIS_PSET } from './analysis-bim.js';
import { STEEL } from './frame/frame-model.js';

export const TAKEDOWN_PSET = 'CadCraft_Takedown';
export const USE_PSET = 'Pset_SpaceOccupancyRequirements';
const G = 9.80665;
/** kg/m³, the figures the frame analysis uses (analysis-bim.js). */
const RHO = { concrete: 2400, timber: 500, steel: STEEL.rho };
const kPa = (mm, rho) => mm / 1000 * rho * G / 1000;
const txt = (s, max = 60) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
const projectOf = (w) => ids(w.api, w.mid, 'IFCPROJECT')[0];
const safe = (f, d) => { try { return f(); } catch (e) { console.error(e); return d; } };

function jsonOf(text, d) { try { const v = JSON.parse(String(text || '')); return v && typeof v === 'object' ? v : d; } catch (e) { return d; } }
const numbers = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [txt(k), Number(v)]).filter(([k, v]) => k && Number.isFinite(v) && v >= 0 && v <= 1000).slice(0, 5000));

export function readTakedownSettings(w) {
  const ps = w.readPset(projectOf(w), TAKEDOWN_PSET) || {};
  const put = jsonOf(ps.Put, []);
  return { live: numbers(jsonOf(ps.Live, {})), weights: numbers(jsonOf(ps.Weights, {})), put: Array.isArray(put) ? put.slice(0, 40000) : [] };
}
const writeSetting = (w, name, value) => w.upsertPset(projectOf(w), TAKEDOWN_PSET, [[name, 'IFCTEXT', JSON.stringify(value)]]);
const projectOp = (fn) => op((w) => { fn(w); const pj = projectOf(w); return { id: pj, ids: [pj], made: new Map() }; });
function setIn(name, key, value) {
  return projectOp((w) => {
    const cur = readTakedownSettings(w)[name.toLowerCase()];
    if (value === null || !Number.isFinite(value)) delete cur[key]; else cur[key] = value;
    writeSetting(w, name, cur);
  });
}
export const setUseLoad = (use, value) => setIn('Live', txt(use), value);
export const setWeight = (guid, value) => setIn('Weights', String(guid), value);
export function setRoomUse(guid, use) {
  return op((w) => {
    const id = w.byGuid(guid);
    if (!id) throw Object.assign(new Error('takedown.err.noroom'), { key: 'takedown.err.noroom' });
    w.upsertPset(id, USE_PSET, [['OccupancyType', 'IFCLABEL', txt(use)]]);
    return { id, ids: [id], made: new Map() };
  });
}

/** MW.1418: one use on many rooms (spaces) as ONE undo step, written as setRoomUse writes it. */
export function setRoomsUse(guids, use) {
  return op((w) => {
    const list = guids.map((g) => w.byGuid(g));
    if (!list.length || list.some((id) => !id)) throw Object.assign(new Error('takedown.err.noroom'), { key: 'takedown.err.noroom' });
    for (const id of list) w.upsertPset(id, USE_PSET, [['OccupancyType', 'IFCLABEL', txt(use)]]);
    return { id: list[0], ids: list, made: new Map() };
  });
}

export function readTakedownInput(W, api, mid) {
  const w = new ModelWriter(W, api, mid);
  const levels = readLevels(w);
  const level = new Map(levels.map((l) => [l.id, l]));
  const settings = readTakedownSettings(w);
  const names = new Map(), supports = [];
  const counts = { column: 0, beam: 0, wall: 0, footing: 0 };
  const LETTER = { column: 'C', beam: 'B', wall: 'W', footing: 'F' };
  const tagOf = (id) => safe(() => txt(val(api.GetLine(mid, id, false).Tag), 24), '');
  /** The element's own Tag, else a mark in the order the elements were made (it stays when one is moved). */
  const markOf = (kind, id) => { counts[kind]++; return tagOf(id) || LETTER[kind] + counts[kind]; };
  const add = (kind, id, guid, storey, s) => {
    supports.push({ id: guid, kind, level: level.get(storey)?.guid || '', ...s });
    names.set(guid, { id, kind, level: level.get(storey)?.guid || '', mark: markOf(kind, id) });
  };
  const byMade = (list) => [...list].sort((a, b) => a.id - b.id);

  const frame = safe(() => readFrameElements(W, api, mid), { elements: [], slabs: [] });
  const storeyOf = w.storeyOf();
  /** A world point in a storey's own plan axes. */
  const local = (st, p) => {
    const M = safe(() => w.storeyWorld(st), null);
    if (!M) return [p[0], p[1]];
    const dx = p[0] - M[12], dy = p[1] - M[13];
    return [dx * M[0] + dy * M[1], dx * M[4] + dy * M[5]];
  };

  const columns = byMade(safe(() => readColumns(w), []));
  const beams = byMade(safe(() => readBeams(w), []));
  const made = new Set([...columns, ...beams].map((x) => x.guid));
  let curved = 0;
  for (const c of columns) {
    const l = level.get(c.storey);
    if (!l) continue;
    const spec = safe(() => memberSpec(c, w), null);
    const z0 = l.elevation + (c.baseOffset || 0), z1 = l.elevation + c.h, len = (z1 - z0) / 1000;
    const self = !spec ? 0 : (spec.mass || spec.area / 1e6 * (RHO[c.material] || RHO.concrete)) * len * G / 1000;
    add('column', c.id, c.guid, c.storey, { a: c.at, z0, z1, size: Math.max(c.width || 0, c.depth || 0), self });
  }
  for (const b of beams) {
    const l = level.get(b.storey);
    if (!l) continue;
    const spec = safe(() => memberSpec(b, w), null);
    const z1 = l.elevation + Math.max(b.top, b.topB ?? b.top), depth = spec?.depth || b.depth || 0;
    const self = !spec ? 0 : (spec.mass || spec.area / 1e6 * (RHO[b.material] || RHO.concrete)) * (b.netLen / 1000) * G / 1000;
    if (b.bulge) curved++;
    add('beam', b.id, b.guid, b.storey, { a: b.a, b: b.b, z0: z1 - depth, z1, size: spec?.width || b.width || 0, self });
  }
  // columns and beams other tools and programs made (no record of ours): their own centre lines
  for (const e of byMade(frame.elements)) {
    if (made.has(e.gid) || (e.type !== 'column' && e.type !== 'beam')) continue;
    const st = storeyOf.get(e.id);
    if (!level.has(st)) continue;
    const len = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1], e.b[2] - e.a[2]) / 1000;
    const self = e.sec.A / 1e6 * (e.mat.rho || RHO.concrete) * len * G / 1000;
    if (e.type === 'column') add('column', e.id, e.gid, st, { a: local(st, e.a), z0: Math.min(e.a[2], e.b[2]), z1: Math.max(e.a[2], e.b[2]), size: e.size, self });
    else add('beam', e.id, e.gid, st, { a: local(st, e.a), b: local(st, e.b), z0: Math.max(e.a[2], e.b[2]) - e.size / 2, z1: Math.max(e.a[2], e.b[2]) + e.size / 2, size: e.size / 2, self });
  }

  // bearing walls: only those ticked Load-bearing
  const walls = new Map();
  let otherWalls = 0;
  const allWalls = byMade(safe(() => readWalls(w), []));
  const openings = safe(() => readOpenings(w, null, allWalls), []);
  for (const x of allWalls) {
    const l = level.get(x.storey);
    if (!l) continue;
    if (safe(() => loadBearingOf(w, x.id)?.value, null) !== true) { otherWalls++; continue; }
    const what = (x.typeName || '') + ' ' + JSON.stringify(x.assembly?.layers || '');
    const rho = /concrete|masonry|brick|block|cmu|stone/i.test(what) ? RHO.concrete : /stud|wood|timber|2x\d/i.test(what) ? RHO.timber : RHO.concrete;
    const h = wallHeight(x, levels, l), z0 = l.elevation + x.baseOffset, z1 = z0 + h;
    const len = Math.hypot(x.b[0] - x.a[0], x.b[1] - x.a[1]);
    const own = settings.weights[x.guid];
    const dead = own ?? kPa(x.t, rho);
    const holes = openings.filter((o) => o.wallGuid === x.guid).reduce((s, o) => s + (o.width || 0) * (o.height || 0), 0);
    add('wall', x.id, x.guid, x.storey, { a: x.a, b: x.b, z0, z1, size: x.t, self: dead * Math.max(0, len * h - holes) / 1e6 });
    walls.set(x.guid, { name: names.get(x.guid).mark, level: l.guid, dead, own: own !== undefined });
  }

  // floors: drawn, made from rooms or the building, and concrete slabs from other programs
  const floors = [], floorInfo = new Map(), seen = new Set();
  const addFloor = (guid, id, storey, f, rho) => {
    const l = level.get(storey);
    seen.add(guid);
    if (!l || !f.outline || f.outline.length < 3) return;
    const own = settings.weights[guid];
    const dead = own ?? rho;
    floors.push({ id: guid, level: l.guid, outline: f.outline, holes: f.holes || [], top: f.top ?? l.elevation + f.offset, thickness: f.thickness, dead });
    floorInfo.set(guid, { name: safe(() => txt(val(api.GetLine(mid, id, false).Name)), '') || guid, level: l.guid, dead, own: own !== undefined });
  };
  /** The floor's own weight from how it is built: a solid slab its thickness, a framed floor its sheathing and joists. */
  const buildUp = (thickness, kind, fr) => {
    if (fr && fr.construction === 'framed') return kPa(fr.sheathing + Math.max(0, thickness - fr.sheathing) * fr.width / fr.spacing, RHO.timber);
    return kPa(thickness, kind === 'wood' && !fr ? RHO.timber : RHO.concrete);
  };
  for (const f of safe(() => readDrawnFloors(w), [])) {
    addFloor(f.guid, f.id, f.storey, { outline: f.points, holes: f.openings.map((o) => o.points), offset: f.offset, thickness: f.thickness }, buildUp(f.thickness, f.kind, f.frame));
  }
  const derived = safe(() => readDerived(w), { floors: [], spaces: [] });
  const loops = new Map();
  const loopsAt = (st) => { if (!loops.has(st)) loops.set(st, safe(() => storeyLoops(w, st), null)); return loops.get(st); };
  for (const f of derived.floors) {
    const lp = loopsAt(f.storey), loop = f.held || (lp && loopAt(f.mode === 'building' ? lp.outlines : lp.rooms, f.seed));
    if (loop) addFloor(f.guid, f.id, f.storey, { outline: loop.poly, holes: loop.holes || [], offset: f.offset, thickness: f.thickness }, buildUp(f.thickness, f.kind, f.frame));
  }
  for (const s of frame.slabs || []) {
    if (seen.has(s.id)) continue;
    const id = w.byGuid(s.id), st = id ? storeyOf.get(id) : null;
    if (!level.has(st)) continue;
    addFloor(s.id, id, st, { outline: s.outline.map((p) => local(st, p)), holes: (s.holes || []).map((h) => h.map((p) => local(st, p))), top: s.z + s.t / 2, thickness: s.t }, kPa(s.t, RHO.concrete));
  }

  const rooms = [], roomShapes = [];
  for (const sp of derived.spaces) {
    const l = level.get(sp.storey);
    if (!l) continue;
    const use = txt(safe(() => w.readPset(sp.id, USE_PSET)?.OccupancyType, ''));
    rooms.push({ guid: sp.guid, level: l.guid, name: [sp.number, sp.name].filter(Boolean).join(' '), use });
    const lp = loopsAt(sp.storey), loop = lp && loopAt(lp.rooms, sp.seed);
    if (loop) roomShapes.push({ level: l.guid, outline: loop.poly, holes: loop.holes || [], use });
  }

  const feet = [], footMarks = new Map();
  for (const f of byMade(safe(() => readFootings(w), []))) {
    const l = level.get(f.storey);
    if (!l) continue;
    feet.push({ id: f.guid, level: l.guid, at: f.at, width: f.width, length: f.length, angle: f.angle, top: l.elevation + f.top, kind: f.kind });
    footMarks.set(f.guid, { mark: markOf('footing', f.id), level: l.guid, kind: f.kind, id: f.id });
  }

  // the frame analysis's floor pressures: the live one for rooms with no use row, the dead one on top of every floor's build-up
  const analysis = safe(() => readAnalysis(W, api, mid), null);
  const pressure = (kind) => (analysis?.cases || []).filter((c) => c.kind === kind).flatMap((c) => c.loads).filter((l) => l.type === 'floor').reduce((s, l) => s - l.p * 1000, 0);

  return {
    input: { floors, supports, rooms: roomShapes, uses: settings.live, live: pressure('live'), dead: pressure('dead'), footings: feet },
    levels: levels.map((l) => ({ guid: l.guid, name: l.name, elevation: l.elevation })),
    names, footings: footMarks, floors: floorInfo, walls, rooms, otherWalls, curved, settings,
  };
}

/**
 * The loads the frame analysis gets: each member's own floor share only (what stands on it arrives through the frame, and the
 * frame counts self weight itself). A beam: a line load over it; a column: a force at its top. Walls are not frame members.
 * `lengths`: GlobalId → the member's analysed length (mm); `fromTop`: the columns whose line starts at their top.
 */
export function planFrameLoads(result, read, lengths, fromTop = new Set()) {
  const loads = [], members = new Set();
  const self = new Map(read.input.supports.map((s) => [s.id, s.self || 0]));
  for (const s of read.input.supports) {
    const L = lengths.get(s.id), r = result.supports.get(s.id);
    if (s.kind === 'wall' || !(L > 0) || !r) continue;
    for (const [kind, kN] of [['dead', r.dead - self.get(s.id)], ['live', r.live]]) {
      const N = Math.round(kN * 1e6) / 1000;
      if (!(N > 0.5)) continue;
      members.add(s.id);
      loads.push({ kind, load: s.kind === 'beam' ? { type: 'udl', member: s.id, dir: 'Z', w: -N / L } : { type: 'point', member: s.id, dir: 'Z', P: -N, a: fromTop.has(s.id) ? 0 : L } });
    }
  }
  return { loads, members: members.size };
}

/** The analysis settings with the planned loads in its first Dead and Live cases; what an earlier run put there is taken out first. */
export function putOnFrame(analysis, planned, previous, caseNames) {
  const next = JSON.parse(JSON.stringify(analysis));
  for (const p of previous || []) {
    const c = next.cases.find((x) => x.id === p.case);
    const i = c ? c.loads.findIndex((l) => JSON.stringify(l) === JSON.stringify(p.load)) : -1;
    if (i >= 0) c.loads.splice(i, 1);
  }
  const put = [];
  for (const { kind, load } of planned) {
    let c = next.cases.find((x) => x.kind === kind);
    if (!c) { c = { id: kind === 'dead' ? 'D' : 'L', name: caseNames[kind], kind, selfWeight: kind === 'dead' ? 1 : 0, loads: [] }; next.cases.push(c); }
    c.loads.push(load);
    put.push({ case: c.id, load });
  }
  return { settings: next, put };
}

export function writePut(analysisJson, put) {
  return projectOp((w) => {
    w.upsertPset(projectOf(w), ANALYSIS_PSET, [['Settings', 'IFCTEXT', analysisJson]]);
    writeSetting(w, 'Put', put);
  });
}

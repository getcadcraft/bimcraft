/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: developer errors (keys the page translates) and IFC file data. */
/**
 * building-from-numbers.js: a whole building from a few numbers (footprint, floors, floor height, roof kind): levels, a wall on every
 * side of the footprint on every level, a floor under each level and a roof made by the roof tools, all in ONE undo step.
 * No DOM: tools/bimcraft-test/program-mass-test.mjs runs it in Node. Plan millimetres, pitches in degrees.
 *
 *   footprintOf({ shape 'rect'|'l'|'t'|'u', width, depth, wingWidth, wingDepth, points }) → [[x, y]…] anticlockwise, corner at 0, 0
 *   specProblem(spec) → '' | 'gen.err.*'
 *   gableEnds(pts) → [edge index]     the arm ends of a footprint that is not a plain rectangle (where its gables go)
 *   buildShellIn(w, { levels [level…, lowest first], pts (world mm), topHeight, wallType, roof, pitch, overhang }) → { walls, floors, roofs }
 *   generateIn(w, spec) · generateBuilding(spec) → op     spec: footprint numbers, floors, floorHeight, roof, pitch, overhang, wallType,
 *        at [x, y], building { name, levels } (a new building beside the ones there), storeys [guid] (use these levels), levelName(i)
 */
import { op, settleFor } from './model-ops.js';
import { readLevels, addLevel, setLevel } from './model-levels.js';
import { addWall, readWalls } from './model-walls.js';
import { addFloor, addRoof, storeyLoops } from './model-slabs.js';
import { placeRoofPlaneIn } from './res-roofplane.js';
import { presetEdges, formatEdges, edgeWalls } from './res-roof.js';
import { insidePoint } from './model-site-mass.js';
import { addBuilding, buildingsOf, storeyNames, uniqueBuildingName } from './building-add.js';
import { inv4, apply4, val } from './ifc-util.js';
import { ringArea as area } from './geom2d.js';

export const SHAPES = ['rect', 'l', 't', 'u'];
export const ROOF_KINDS = ['flat', 'gable', 'hip', 'shed', 'mansard', 'barrel'];
export const DEFAULTS = { shape: 'rect', width: 12000, depth: 8000, floors: 2, floorHeight: 3000, roof: 'gable', pitch: 30, overhang: 300, wallType: 'ext-2x6' };
const ROOF_T = 203.2;   // a flat roof's thickness (8 in)
const refuse = (key) => { throw Object.assign(new Error(key), { key }); };
const inRange = (v, lo, hi) => Number.isFinite(v) && v >= lo && v <= hi;

export function footprintOf({ shape = 'rect', width = DEFAULTS.width, depth = DEFAULTS.depth, wingWidth = 0, wingDepth = 0, points = null } = {}) {
  if (points) {
    const P = points.map((p) => [Number(p[0]), Number(p[1])]);
    return area(P) < 0 ? P.reverse() : P;
  }
  const W = Number(width), D = Number(depth);
  // the wing: how wide an arm is (l, t, u) and how deep the bar it grows from is; a third / half of the outline when not said
  const a = Number(wingWidth) > 0 ? Math.min(Number(wingWidth), shape === 'u' ? W * 0.45 : W * 0.9) : W / 3;
  const b = Number(wingDepth) > 0 ? Math.min(Number(wingDepth), D * 0.9) : D / 2;
  if (shape === 'l') return [[0, 0], [W, 0], [W, b], [a, b], [a, D], [0, D]];
  if (shape === 't') return [[0, D - b], [(W - a) / 2, D - b], [(W - a) / 2, 0], [(W + a) / 2, 0], [(W + a) / 2, D - b], [W, D - b], [W, D], [0, D]];
  if (shape === 'u') return [[0, 0], [W, 0], [W, D], [W - a, D], [W - a, D - b], [a, D - b], [a, D], [0, D]];
  return [[0, 0], [W, 0], [W, D], [0, D]];
}

export function specProblem(s) {
  if (!s.points) {
    if (!SHAPES.includes(s.shape || 'rect')) return 'gen.err.shape';
    if (!inRange(Number(s.width ?? DEFAULTS.width), 1000, 1e6) || !inRange(Number(s.depth ?? DEFAULTS.depth), 1000, 1e6)) return 'gen.err.size';
  } else if (!Array.isArray(s.points) || s.points.length < 3 || s.points.length > 200 || s.points.some((p) => !Array.isArray(p) || !Number.isFinite(Number(p[0])) || !Number.isFinite(Number(p[1])))
    || Math.abs(area(s.points.map((p) => [Number(p[0]), Number(p[1])]))) < 1e6) return 'gen.err.shape';
  if (!Number.isInteger(Number(s.floors ?? DEFAULTS.floors)) || !inRange(Number(s.floors ?? DEFAULTS.floors), 1, 200)) return 'gen.err.floors';
  if (!inRange(Number(s.floorHeight ?? DEFAULTS.floorHeight), 1000, 100000)) return 'new.err.height';
  if (!ROOF_KINDS.includes(s.roof ?? DEFAULTS.roof)) return 'gen.err.roof';
  if ((s.roof ?? DEFAULTS.roof) !== 'flat' && !inRange(Number(s.pitch ?? DEFAULTS.pitch), 1, 75)) return 'gen.err.pitch';
  if (!inRange(Number(s.overhang ?? DEFAULTS.overhang), 0, 5000)) return 'gen.err.overhang';
  return '';
}

export function gableEnds(P) {
  const n = P.length, len = (i) => Math.hypot(P[(i + 1) % n][0] - P[i % n][0], P[(i + 1) % n][1] - P[i % n][1]);
  const convex = (i) => { const a = P[(i + n - 1) % n], b = P[i % n], c = P[(i + 1) % n]; return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) > 0; };
  const out = [];
  for (let i = 0; i < n; i++) if (convex(i) && convex((i + 1) % n) && len(i) <= len((i + n - 1) % n) + 1 && len(i) <= len((i + 1) % n) + 1) out.push(i);
  return out;
}

function pitchedRoof(w, top, seed, { roof, pitch, overhang }) {
  const L = storeyLoops(w, top.id);
  const inside = (P, p) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  const outline = L.outlines.find((o) => inside(o.poly, seed));
  if (!outline) refuse('model.err.nobuilding2');
  const P = outline.poly, rect = P.length === 4;
  let edges = '', shape = null;
  if (roof === 'gable' || roof === 'shed') {
    let map = presetEdges(P, L.walls, roof === 'shed' ? 'shed' : 'gable-short');
    if (!map && roof === 'gable') { const guids = edgeWalls(P, L.walls); map = new Map(gableEnds(area(P) < 0 ? [...P].reverse() : P).map((i) => { const k = area(P) < 0 ? (P.length * 2 - 2 - i) % P.length : i; return [guids[k] || '@' + k, { kind: 'gable' }]; })); }
    if (!map || !map.size) refuse('gen.err.gable');
    edges = formatEdges(map);
  }
  if (roof === 'mansard') shape = { kind: 'mansard', lower: 70, upper: Math.min(45, pitch), brk: Math.min(2400, top.height) };
  if (roof === 'barrel') {
    // FX.1113: any outline: the arch over the smallest rectangle round it, cut to the outline
    const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]);
    const side = rect ? (i) => Math.hypot(P[(i + 1) % 4][0] - P[i][0], P[(i + 1) % 4][1] - P[i][1]) : (i) => (i ? Math.max(...ys) - Math.min(...ys) : Math.max(...xs) - Math.min(...xs));
    shape = { kind: 'barrel', rise: Math.round(Math.min(side(0), side(1)) / 4), springs: 'long' };
  }
  return addRoof(w, { storey: top.id, seed, pitch, overhang, edges, shape, host: top.id }).id;
}

/** Walls, floors and roof round `pts` (the walls' outer face) on the given levels (lowest first). */
export function buildShellIn(w, { levels, pts, topHeight = 0, wallType = DEFAULTS.wallType, roof = DEFAULTS.roof, pitch = DEFAULTS.pitch, overhang = DEFAULTS.overhang }) {
  if (!levels?.length) refuse('model.err.nolevel');
  if (!pts || pts.length < 3 || Math.abs(area(pts)) < 1) refuse('gen.err.shape');
  const ring = area(pts) < 0 ? [...pts].reverse() : pts;
  const planOf = (l) => { const inv = inv4(w.storeyWorld(l.id)); return ring.map((p) => { const q = apply4(inv, p[0], p[1], 0); return [q[0], q[1]]; }); };
  const walls = [], floors = [], roofs = [];
  levels.forEach((l, k) => {
    const plan = planOf(l), above = levels[k + 1];
    for (let i = 0; i < plan.length; i++) {
      const a = plan[i], b = plan[(i + 1) % plan.length];
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1) continue;
      walls.push(addWall(w, { storey: l.id, a, b, typeKey: wallType, topLevel: above ? above.guid : '', height: above ? 0 : topHeight || l.height, extSide: 'right', justification: 'exterior' }).id);
    }
  });
  settleFor(w, levels.map((l) => l.id));
  for (const l of levels) floors.push(addFloor(w, { storey: l.id, seed: insidePoint(planOf(l)), mode: 'building', kind: 'concrete' }).id);
  if (roof) {
    const top = levels[levels.length - 1], plan = planOf(top);
    if (roof === 'flat') roofs.push(placeRoofPlaneIn(w, { level: top.guid, host: top.guid, points: plan, pitch: 0, base: topHeight || top.height, thickness: ROOF_T }).id);
    else roofs.push(pitchedRoof(w, { ...top, height: topHeight || top.height }, insidePoint(plan), { roof, pitch, overhang }));
  }
  return { walls, floors, roofs };
}

/** The levels the building stands on: the given storeys, else the first building's (empty of walls) evened out, else a new building's. */
function levelsFor(w, { storeys, floors, floorHeight, levelName, name, building, at }) {
  const pick = (guids) => { const L = readLevels(w); return guids.map((g) => L.find((l) => l.guid === g)).filter(Boolean); };
  if (storeys?.length) return { levels: pick(storeys) };
  const nameOf = levelName || ((i) => 'Level ' + (i + 1));
  if (building || readWalls(w).length) {   // its own IfcBuilding with its own levels, in the same step
    const site = buildingsOf(w), used = readLevels(w);
    const title = uniqueBuildingName(site.map((b) => b.name), building?.name || name || 'Building');
    const names = storeyNames(used.map((l) => l.name), title, Array.from({ length: floors }, (_, i) => ({ name: building?.levels?.[i]?.name || nameOf(i) })));
    const base = building?.levels?.[0]?.elevation ?? (used.length ? used[0].elevation : 0);
    const made = addBuilding(w, { name: title, at: building ? at : undefined, content: !building, levels: names.map((n, i) => ({ name: n, elevation: base + i * floorHeight, height: floorHeight })) });
    const levels = pick(made.storeys.map((s) => val(w.api.GetLine(w.mid, s.id, false).GlobalId)));
    return { levels, building: { name: title, storeys: levels.map((l) => ({ guid: l.guid })) } };
  }
  let L = readLevels(w);
  if (!L.length) refuse('model.err.nolevel');
  const base = L[0].elevation;
  for (let i = 0; i < floors; i++) {
    L = readLevels(w);
    const z = base + i * floorHeight;
    if (L[i]) setLevel(w, L[i].guid, { elevation: z, height: floorHeight, shiftAbove: false });
    else addLevel(w, { name: nameOf(i), elevation: z, height: floorHeight, guid: val(w.guid()) });
  }
  return { levels: readLevels(w).slice(0, floors) };
}

export function generateIn(w, spec) {
  const s = { ...DEFAULTS, ...Object.fromEntries(Object.entries(spec || {}).filter(([, v]) => v !== undefined && v !== null && v !== '')) };
  const bad = specProblem(s);
  if (bad) refuse(bad);
  const floors = Number(s.floors), floorHeight = Number(s.floorHeight);
  const at = s.at || [0, 0];
  const pts = footprintOf(s).map((p) => [p[0] + at[0], p[1] + at[1]]);
  const stood = levelsFor(w, { ...s, floors, floorHeight }), levels = stood.levels;
  const made = buildShellIn(w, { levels, pts, topHeight: floorHeight, wallType: s.wallType, roof: s.roof, pitch: Number(s.pitch), overhang: Number(s.overhang) });
  return { ...made, levels, pts, building: stood.building };
}

/** ONE undo step; .result() → { walls, floors, roofs, levels, pts } of the last run. */
export function generateBuilding(spec) {
  let last = null;
  const run = op((w) => {
    last = generateIn(w, spec);
    const all = [...last.walls, ...last.floors, ...last.roofs];
    return { id: all[0] ?? null, ids: all, made: new Map() };
  });
  const o = (ed) => run(ed);
  o.result = () => last;
  return o;
}

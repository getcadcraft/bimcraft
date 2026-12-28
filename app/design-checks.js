/* SPDX-License-Identifier: Apache-2.0 */
/**
 * design-checks.js — BimCraft's own Design checks (0.12 DOME.22): does the design work to live in and to build? DOM-free and
 * host-free: plain data in (design-read.js makes it from a model), findings out. bin/test-bimcraft.mjs --design.
 *
 * It is not the Clash check (elements overlapping) and not Model checks (missing or wrong data), and it uses neither.
 * Every limit is a STARTING FIGURE OF OURS, not from any standard, and the person types over it. Nothing here is a code check.
 *
 *   runDesignChecks(input, limits) → { findings, counted: { openings, rooms, stairs, ramps, floors }, skipped: [{ kind, n }] }
 *   finding = { id, group ('openings' | 'rooms' | 'stairs' | 'edges'), kind, level ('act' | 'look'), vars, figures: [{ id, value, unit
 *     ('mm' | 'm2' | 'ratio') }], guids: [GlobalId], storey, basis (0.14 MW.595: basisOf) }          words are the host's: dc.f.<kind>.title / .why
 *
 * input = {
 *   doors / things (0.16 MW.1041, door-clear.js's header): the doors and what may stand in their swing; group 'doorclear'
 *   terminals / ceilings / notFlatCeilings (0.16 MW.1471, ceiling-terminals.js's header); group 'ceilingterminals'
 *   walls:    [{ guid, storey, a, b, len, t, base, height, shaped, external?, building?, buildingName? }]            plan mm of the level; base = height of the wall's foot, model z
 *   openings: [{ guid, kind ('door' | 'window' | 'gap'), wall, offset, width, height, top (above the wall's foot), sillAbs (above the level), name }]
 *   doorPoints: [{ guid, storey, points: [[x, y]] }]                            doors not hosted on a BimCraft wall (their placement)
 *   rooms:    [{ storey, poly, holes, area, name, labels?: [number, name, object type] (as typed), walls: [guid], guid, separated (a room separator is part of its edge) }]
 *   levels:   [{ storey, name, elev, building }]                                (0.16: the levels of the model; building = the GlobalId of the building above, '' if none)
 *   stairs:   [{ guid, name, kind, width, riser, tread, parts: Set of its own parts' GlobalIds, walk: [{ x, y, z }] (model mm, on the treads),
 *                ends: [{ x, y, z (model mm), storey, local: [x, y] (that level's plan) }] (foot and top) }]
 *   ramps:    [{ guid, name, width, slope (1 : n), parts, walk, ends }]
 *   slabs:    [{ guid, name, kind ('floor' | 'ceiling'), poly, holes: [poly], z0, z1, edge (a floor a person drew: its edges are checked),
 *                level (the elevation of its level), partOf }]                  model mm
 *   guards:   [{ points: [[x, y]], z (model z of its foot), height }]           guard railings (handrails are not guards)
 *   solids:   [{ a, b, t, z0, z1 }]                                             walls in model z, as barriers at floor edges
 *   covered:  Set of 'guid|topic' that a regulations add-on already reports     topics: riser, tread, width
 * }
 */
import { bearingFindings, cleanBearing } from './beam-bearing.js';
import { offDrawingFindings, cleanOffDrawing } from './off-drawing.js';
import { doorClearFindings } from './door-clear.js';   // 0.16 MW.1041: Door clearance (it imports nothing from here)
import { ceilingTerminalFindings } from './ceiling-terminals.js';   // 0.16 MW.1471: Ceiling air terminals
import { outsideShell } from './outside-shell.js';   // 0.16 MW.1586: Outside the shell (it imports nothing)
import { say as shellSay } from './outside-words.js';
import { LIVING_START, LIVING_RANGE, LIVING_UNITS, roleOf, wordsOf, FIXTURE_WORDS } from './living-checks.js';   // 0.13 MW.100: the Living group's limits join ours
export const DESIGN_START = {
  endRoom: 50,        // mm of wall left between an opening and the end of its wall, or the face of the wall it meets
  topRoom: 100,       // mm of wall left over the head of an opening
  roomMin: 1.5,       // m2: a smaller closed space is not counted as a room (a shaft, a chase)
  roomLive: 6.5,      // m2: a named room to live in smaller than this is a look finding (0 = off; 0.16 MW.1153)
  stairWidth: 900, stairRiser: 200, stairTread: 250,   // mm
  headroom: 2000,     // mm clear over every step and along every ramp
  rampSlope: 12,      // 1 : n, no steeper than this
  rampWidth: 900,     // mm
  guardDrop: 600,     // mm: a floor edge with a bigger drop than this wants a guard
  guardHeight: 900,   // mm: what counts as a guard
  groundStep: 500,    // mm between the ground heights read along an outside wall (0.15 MW.688)
  groundBuried: 0,    // mm the ground may stand above the floor
  groundHang: 300,    // mm of open gap between the ground and a wall's base
  groundRise: 20,     // mm the ground may be higher 1 m out than at the wall (water runs to the wall)
  doorLanding: 900,   // mm deep in front of each side of a door that is kept clear (0 = the landing part off; 0.16 MW.1041)
  ceilTouch: 5,       // mm a terminal may reach over a ceiling grid line or edge and still be a touch (0.16 MW.1471)
  ceilHeight: 25,     // mm a terminal's face may stand off the ceiling's underside (0 = off)
  shellTol: 20,       // mm a part may come past the outside face of the walls, or above the roof (0.16 MW.1586)
  ...LIVING_START,    // 0.13 MW.100: people, legShort, legLong, sumMax, turnDia, walkMin, perBath, perWc
};
/** Where the person's typed limits are kept (this browser). */
export const LIMITS_KEY = 'bimcraft.designlimits';
/** The typed limits as stored; {} when none, or with no window (then the starting figures hold). Never throws. */
export function readTypedLimits() { try { return JSON.parse((typeof localStorage !== 'undefined' && localStorage.getItem(LIMITS_KEY)) || '{}') || {}; } catch (e) { return {}; } }
export const DESIGN_FIELDS = Object.keys(DESIGN_START);
const LIMITS = { endRoom: [0, 2000], topRoom: [0, 2000], roomMin: [0.1, 100], roomLive: [0, 100], stairWidth: [300, 5000], stairRiser: [50, 500], stairTread: [100, 800], headroom: [1000, 4000], rampSlope: [2, 50], rampWidth: [300, 5000], guardDrop: [50, 5000], guardHeight: [300, 2500], groundStep: [100, 5000], groundBuried: [0, 3000], groundHang: [0, 3000], groundRise: [0, 1000], doorLanding: [0, 3000], ceilTouch: [0, 200], ceilHeight: [0, 1000], shellTol: [0, 2000], ...LIVING_RANGE};
/** What each box measures: 'mm' (shown in the person's length unit), 'm2', 'ratio' (1 : n). */
export const DESIGN_UNITS = { roomMin: 'm2', roomLive: 'm2', rampSlope: 'ratio', ...LIVING_UNITS };

/** The typed limits over the starting figures. → { values, from: { field: 'yours' | 'start' }, problems: [{ field, lo, hi }] }. Never throws. */
export function cleanLimits(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {}, values = {}, from = {}, problems = [];
  for (const k of DESIGN_FIELDS) {
    const v = src[k], [lo, hi] = LIMITS[k], n = Number(v);
    if (v === undefined || v === null || v === '') { values[k] = DESIGN_START[k]; from[k] = 'start'; continue; }
    if (!Number.isFinite(n) || n < lo || n > hi) { values[k] = DESIGN_START[k]; from[k] = 'start'; problems.push({ field: k, lo, hi }); continue; }
    values[k] = n; from[k] = 'yours';
  }
  return { values, from, problems };
}

/**
 * 0.14 MW.595: what each finding rests on. A kind with a typed-over limit rests on OUR starting figure ('ours'), or on the person's own ('yours' =
 * the box holds their figure); a kind with no limit rests on a method (the model's geometry as drawn, or the spiral stair's labelled least going).
 */
export const BASIS_FIELD = {
  nearend: 'endRoom', nearhead: 'topRoom', stairnarrow: 'stairWidth', riserhigh: 'stairRiser', treadshort: 'stairTread', windergoing: 'stairTread', stairhead: 'headroom', ramphead: 'headroom',
  rampsteep: 'rampSlope', rampnarrow: 'rampWidth', edgesunk: 'guardDrop', edgelevel: 'guardDrop', edgeraised: 'guardDrop',
  legshort: 'legShort', leglong: 'legLong', summax: 'sumMax', turnshort: 'turnDia', triangle: 'legShort', crossed: 'walkMin', nofurniture: 'people', trimissing: 'people', bathsshort: 'perBath', wcshort: 'perWc', bedsshort: 'people',
};
Object.assign(BASIS_FIELD, { roomsmall: 'roomLive' });   // 0.16 MW.1153
Object.assign(BASIS_FIELD, { 'door.landing': 'doorLanding' });   // 0.16 MW.1041
Object.assign(BASIS_FIELD, { 'ct.across': 'ceilTouch', 'ct.edge': 'ceilTouch', 'ct.height': 'ceilHeight' });   // 0.16 MW.1471
Object.assign(BASIS_FIELD, { groundburied: 'groundBuried', groundhang: 'groundHang', groundfall: 'groundRise' });   // 0.15 MW.688
Object.assign(BASIS_FIELD, { shellpast: 'shellTol', shellout: 'shellTol', shellroof: 'shellTol' });   // 0.16 MW.1586
const BASIS_METHOD = { treadnarrow: 'spiral', windernarrow: 'spiral' };
/** → { kind: 'ours', yours } | { kind: 'method', method } for a finding's kind; `from` = cleanLimits().from. Never null. */
export function basisOf(kind, from = {}) {
  const f = BASIS_FIELD[kind];
  if (f) return { kind: 'ours', yours: from[f] === 'yours' };
  return { kind: 'method', method: BASIS_METHOD[kind] || 'geometry' };
}

// ---------------------------------------------------------------------------------------------------------------- plan geometry
export function inPoly(p, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}
export function segDist(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
  const t = L > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
export const ringDist = (p, poly) => poly.reduce((m, a, i) => Math.min(m, segDist(p, a, poly[(i + 1) % poly.length])), Infinity);
const onSolid = (slab, p) => inPoly(p, slab.poly) && !(slab.holes || []).some((h) => inPoly(p, h));

/** A point on a wall's own line, s mm along it (curved walls: along the arc). */
export function wallPoint(wall, s) {
  const [ax, ay] = wall.a, [bx, by] = wall.b, chord = Math.hypot(bx - ax, by - ay) || 1, u = [(bx - ax) / chord, (by - ay) / chord];
  if (!wall.bulge) return [ax + u[0] * s, ay + u[1] * s];
  const sweep = 4 * Math.atan(wall.bulge), R = chord / (2 * Math.sin(sweep / 2));   // signed: + anticlockwise
  const n = [-u[1], u[0]], h = R * Math.cos(sweep / 2), c = [(ax + bx) / 2 + n[0] * h, (ay + by) / 2 + n[1] * h];
  const a0 = Math.atan2(ay - c[1], ax - c[0]), th = a0 + (s / wall.len) * sweep, r = Math.abs(R);
  return [c[0] + r * Math.cos(th), c[1] + r * Math.sin(th)];
}
/** How much of a wall's length at one end is taken by a wall it meets at an angle there: half that wall's thickness (0 = a free end or a straight run-on). */
export function cornerAt(wall, walls, end) {
  const L = wall.len, p = wallPoint(wall, end === 'a' ? 0 : L), q = wallPoint(wall, end === 'a' ? Math.min(100, L) : Math.max(0, L - 100));
  const d = [q[0] - p[0], q[1] - p[1]], dl = Math.hypot(d[0], d[1]) || 1;
  let out = 0;
  for (const o of walls) {
    if (o.guid === wall.guid || o.storey !== wall.storey) continue;
    if (segDist(p, o.a, o.b) > 5) continue;
    const e = [o.b[0] - o.a[0], o.b[1] - o.a[1]], el = Math.hypot(e[0], e[1]) || 1;
    if (Math.abs((d[0] * e[1] - d[1] * e[0]) / (dl * el)) < 0.2) continue;   // in line: the wall runs on, nothing takes the end
    out = Math.max(out, o.t / 2);
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------- the checks
const mk = (group, kind, level, id, vars, figures, guids, storey = null) => ({ id: kind + ':' + id, group, kind, level, vars, figures, guids: guids.filter(Boolean), storey });
const mm = (id, value) => ({ id, value, unit: 'mm' });

export function openingChecks(input, v) {
  const out = [], walls = input.walls || [], byGuid = new Map(walls.map((w) => [w.guid, w]));
  for (const o of input.openings || []) {
    const w = byGuid.get(o.wall);
    if (!w || o.kind === 'gap') continue;
    const sides = [['a', o.offset - cornerAt(w, walls, 'a')], ['b', w.len - o.offset - o.width - cornerAt(w, walls, 'b')]];
    const worst = sides.reduce((a, b) => (b[1] < a[1] ? b : a));
    const vars = { name: o.name, opening: o.kind };
    if (worst[1] < -0.5) out.push(mk('openings', 'pastend', 'act', o.guid, vars, [mm('over', -worst[1]), mm('width', o.width), mm('wallLength', w.len)], [o.guid, w.guid], w.storey));
    else if (worst[1] < v.endRoom - 0.5) out.push(mk('openings', 'nearend', 'look', o.guid, vars, [mm('left', Math.max(0, worst[1])), mm('limit', v.endRoom)], [o.guid, w.guid], w.storey));
    if (w.shaped) continue;   // a shaped or attached wall's top is not one height: not judged
    const over = w.height - o.top;
    if (over < -0.5) out.push(mk('openings', 'tall', 'act', o.guid, vars, [mm('over', -over), mm('head', o.top), mm('wallHeight', w.height)], [o.guid, w.guid], w.storey));
    else if (over < v.topRoom - 0.5) out.push(mk('openings', 'nearhead', 'look', o.guid, vars, [mm('left', Math.max(0, over)), mm('limit', v.topRoom)], [o.guid, w.guid], w.storey));
  }
  return out;
}

/** Is there a way into the room on foot: a door or a full-height gap on its edge, a room separator, or a stair or ramp that starts or arrives inside it. */
export function roomHasWayIn(room, input) {
  const walls = input.walls || [], byGuid = new Map(walls.map((w) => [w.guid, w]));
  const rings = [room.poly, ...(room.holes || [])];
  const near = (p, d) => rings.some((r) => ringDist(p, r) <= d);
  if (room.separated) return true;
  for (const o of input.openings || []) {
    const w = byGuid.get(o.wall);
    if (!w || w.storey !== room.storey) continue;
    if (!(o.kind === 'door' || (o.kind === 'gap' && o.sillAbs <= 50 && o.height >= 1800))) continue;
    // the opening's middle and quarter points on the wall's own line
    for (const f of [0.25, 0.5, 0.75]) if (near(wallPoint(w, o.offset + o.width * f), w.t / 2 + 40)) return true;
  }
  for (const d of input.doorPoints || []) if (d.storey === room.storey && d.points.some((p) => near(p, 600))) return true;
  for (const s of [...(input.stairs || []), ...(input.ramps || [])]) {
    if ((s.ends || []).some((e) => e.storey === room.storey && onSolid({ poly: room.poly, holes: room.holes }, e.local || [e.x, e.y]))) return true;
  }
  return false;
}
/**
 * 0.16 MW.1153: names of rooms that are small on purpose (a bath, a closet, a hall); a room so named gets no room-size finding. Matched on typed
 * names, never translated; English, Spanish and French words. One place, read by roomChecks.
 */
export const SMALL_ROOM_WORDS = [
  'bath', 'bathroom', 'baths', 'bathrooms', 'wc', 'wcs', 'toilet', 'toilets', 'closet', 'closets', 'wardrobe', 'store', 'storage', 'pantry', 'hall', 'halls', 'hallway', 'corridor', 'corridors', 'landing', 'utility', 'laundry', 'garage', 'plant',
  'bano', 'baño', 'aseo', 'servicio', 'vestidor', 'armario', 'ropero', 'trastero', 'almacen', 'almacén', 'despensa', 'pasillo', 'vestibulo', 'vestíbulo', 'recibidor', 'rellano', 'lavadero', 'lavanderia', 'lavandería', 'cochera', 'sala de maquinas', 'sala de máquinas',
  'salle de bain', 'salle de bains', 'sdb', 'toilettes', 'cabinet de toilette', 'placard', 'dressing', 'penderie', 'debarras', 'débarras', 'rangement', 'cellier', 'garde-manger', 'couloir', 'entree', 'entrée', 'palier', 'buanderie', 'local technique',
];
const smallRe = new RegExp('(^|[^\\p{L}\\p{N}])(' + SMALL_ROOM_WORDS.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+')).join('|') + ')(?![\\p{L}\\p{N}])', 'iu');
/** True when a typed room name is one of the left-out words (SMALL_ROOM_WORDS). */
export function isSmallRoomName(...texts) { return smallRe.test(texts.filter(Boolean).join(' ')); }
/** 0.16 MW.1153: an area in the model's units for words: m2, or ft2 for a model in feet and inches (m2 in, never rounded below 4 figures). */
export function roomAreaText(m2, imperial = false) { return imperial ? Number((m2 * 10.7639104167).toPrecision(5)) + ' ft²' : Number(Number(m2).toPrecision(6)) + ' m²'; }
export function roomChecks(input, v) {
  const out = [];
  let n = 0;
  for (const r of input.rooms || []) {
    if (r.area / 1e6 < v.roomMin) continue;
    n++;
    if (v.roomLive > 0 && r.area / 1e6 < v.roomLive && !isSmallRoomName(...(r.labels || [r.name]))) out.push(mk('rooms', 'roomsmall', 'look', r.storey + ':' + Math.round(r.poly[0][0]) + ',' + Math.round(r.poly[0][1]) + ':small', { name: r.name, min: v.roomLive }, [{ id: 'area', value: r.area / 1e6, unit: 'm2' }], [r.guid, ...(r.walls || [])], r.storey));
    if (!roomHasWayIn(r, input)) out.push(mk('rooms', 'nodoor', 'act', r.storey + ':' + Math.round(r.poly[0][0]) + ',' + Math.round(r.poly[0][1]), { name: r.name }, [{ id: 'area', value: r.area / 1e6, unit: 'm2' }], [r.guid, ...(r.walls || [])], r.storey));
  }
  return { findings: out, counted: n };
}

/** The least clear height over the walking surface, and what is over that spot: floors and ceilings only. */
export function headroomOf(item, slabs) {
  let best = null;
  const own = item.parts || new Set();
  for (const p of item.walk || []) {
    for (const s of slabs) {
      if (own.has(s.guid) || s.z0 <= p.z + 1) continue;   // under the walking point, or this stair's or ramp's own part
      if (!onSolid(s, [p.x, p.y])) continue;
      const h = s.z0 - p.z;
      if (!best || h < best.height) best = { height: h, slab: s, at: p };
    }
  }
  return best;
}
export function stairChecks(input, v) {
  const out = [], covered = input.covered || new Set(), has = (g, k) => covered.has(g + '|' + k);
  for (const s of input.stairs || []) {
    const vars = { name: s.name };
    if (s.width < v.stairWidth - 0.5 && !has(s.guid, 'width')) out.push(mk('stairs', 'stairnarrow', 'look', s.guid, vars, [mm('width', s.width), mm('limit', v.stairWidth)], [s.guid]));
    if (s.kind !== 'spiral') {   // a spiral stair's treads are wedges: these two figures do not describe them
      if (s.riser > v.stairRiser + 0.5 && !has(s.guid, 'riser')) out.push(mk('stairs', 'riserhigh', 'look', s.guid, vars, [mm('riser', s.riser), mm('limit', v.stairRiser)], [s.guid]));
      if (s.tread < v.stairTread - 0.5 && !has(s.guid, 'tread')) out.push(mk('stairs', 'treadshort', 'look', s.guid, vars, [mm('tread', s.tread), mm('limit', v.stairTread)], [s.guid]));
    }
    // 0.14 MW.523: a curved flight's narrow end (the inner edge), against the spiral stair's labelled least going (res-stair.js SPIRAL_LIMITS.treadMin)
    if (s.narrow != null && s.narrow < s.narrowMin - 0.5) out.push(mk('stairs', 'treadnarrow', 'look', s.guid, vars, [mm('tread', s.narrow), mm('limit', s.narrowMin)], [s.guid]));
    // MW.877: winders on a U stair: the going on the walk line against the tread limit, the narrow end against its labelled least (res-stair.js WINDER_NARROW)
    if (s.winders) {
      if (s.winders.goingMin != null && s.winders.going < s.winders.goingMin - 0.5) out.push(mk('stairs', 'windergoing', 'look', s.guid, vars, [mm('tread', s.winders.going), mm('limit', s.winders.goingMin)], [s.guid]));
      if (s.winders.narrow < s.winders.narrowMin - 0.5) out.push(mk('stairs', 'windernarrow', 'look', s.guid, vars, [mm('tread', s.winders.narrow), mm('limit', s.winders.narrowMin)], [s.guid]));
    }
    // 0.14 MW.523: treads standing out of a wall need a wall on their side (the open gap between treads is judged only by a rule set's own limit: addons/regs stairRows)
    if (s.cant && s.cant.held < s.cant.treads) out.push(mk('stairs', 'cantnowall', 'act', s.guid, { ...vars, side: s.cant.side, n: s.cant.treads - s.cant.held, all: s.cant.treads }, [], [s.guid]));
    const h = headroomOf(s, input.slabs || []);
    if (h && h.height < v.headroom - 0.5 && !has(s.guid, 'headroom')) out.push(mk('stairs', 'stairhead', 'act', s.guid, { ...vars, over: h.slab.name }, [mm('clear', h.height), mm('limit', v.headroom)], [s.guid, h.slab.guid]));
  }
  for (const r of input.ramps || []) {
    const vars = { name: r.name };
    if (r.ruleBroken) {   // 0.14 MW.344: a ramp with a kind is checked against its rule set, each broken rule with the measured and the allowed value (these replace the two limits below)
      for (const c of r.ruleBroken) out.push(mk('stairs', 'ramprule', 'look', r.guid + '.' + c.rule, { ...vars, rule: c.word, set: r.ruleSet }, [{ id: 'measured', value: c.measured, unit: c.unit }, { id: 'allowed', value: c.allowed, unit: c.unit }], [r.guid]));
    } else if (r.ruleSet !== undefined) { /* passes its rule set */ } else if (r.slope < v.rampSlope - 1e-6) out.push(mk('stairs', 'rampsteep', 'look', r.guid, vars, [{ id: 'slope', value: r.slope, unit: 'ratio' }, { id: 'limit', value: v.rampSlope, unit: 'ratio' }], [r.guid]));
    if (r.ruleSet === undefined && r.width < v.rampWidth - 0.5) out.push(mk('stairs', 'rampnarrow', 'look', r.guid, vars, [mm('width', r.width), mm('limit', v.rampWidth)], [r.guid]));
    const h = headroomOf(r, input.slabs || []);
    if (h && h.height < v.headroom - 0.5) out.push(mk('stairs', 'ramphead', 'act', r.guid, { ...vars, over: h.slab.name }, [mm('clear', h.height), mm('limit', v.headroom)], [r.guid, h.slab.guid]));
  }
  return out;
}

/**
 * 0.16: a level (not the lowest one that holds a floor or a room) that no stair or ramp end names. One finding a level, in a building
 * with more than one such level. A level with no floor and no room is not asked for a stair.
 */
export function stairLevelChecks(input) {
  const out = [], reached = new Set();
  for (const s of [...(input.stairs || []), ...(input.ramps || [])]) for (const e of s.ends || []) if (e && e.storey != null) reached.add(e.storey);
  const used = new Set();
  for (const s of input.slabs || []) if (s.edge && s.kind === 'floor') used.add(s.storey != null ? 's' + s.storey : s.level);
  const byLevel = new Map((input.levels || []).map((l) => [l.storey, l]));
  const hold = new Set();
  for (const l of input.levels || []) if (used.has('s' + l.storey) || used.has(l.elev)) hold.add(l.storey);
  for (const r of input.rooms || []) if (byLevel.has(r.storey)) hold.add(r.storey);
  const groups = new Map();
  for (const st of hold) { const l = byLevel.get(st), b = l.building || ''; if (!groups.has(b)) groups.set(b, []); groups.get(b).push(l); }
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    list.sort((a, b) => a.elev - b.elev);
    for (const l of list.slice(1)) if (!reached.has(l.storey)) out.push(mk('stairs', 'nostairlevel', 'look', 'lvl:' + l.storey, { name: l.name }, [], [], l.storey));
  }
  return out;
}

/**
 * The edges of the floors a person drew. At points along each edge: what is the walking surface just outside? A drop (or a rise: a sunk
 * area's edge, where the surrounding floor is the high side) greater than the typed figure, with no wall, half wall or guard railing of
 * the typed height there and no stair or ramp arriving, is open. → one finding a floor, with the unguarded length and the biggest drop.
 */
export function edgeChecks(input, v) {
  const out = [], seen = [];
  const floors = (input.slabs || []).filter((s) => s.kind === 'floor');
  const accessed = (p, z) => [...(input.stairs || []), ...(input.ramps || [])].some((s) => (s.ends || []).some((e) => Math.abs(e.z - z) <= 60 && Math.hypot(e.x - p[0], e.y - p[1]) <= (s.width || 900) / 2 + 150));
  const guarded = (p, top) => {
    for (const w of input.solids || []) if (segDist(p, w.a, w.b) <= w.t / 2 + 150 && w.z0 <= top + 100 && w.z1 >= top + v.guardHeight - 1) return true;
    for (const g of input.guards || []) {
      if (Math.abs(g.z - top) > 300 || g.height < v.guardHeight - 1) continue;
      for (let i = 0; i + 1 < g.points.length; i++) if (segDist(p, g.points[i], g.points[i + 1]) <= 200) return true;
    }
    return false;
  };
  for (const f of floors.filter((s) => s.edge)) {
    let open = 0, drop = 0, raised = 0, sunk = 0, other = null, toLevel = false;
    for (let i = 0; i < f.poly.length; i++) {
      const a = f.poly[i], b = f.poly[(i + 1) % f.poly.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 50) continue;
      const n = Math.max(1, Math.ceil(len / 150)), step = len / n;
      let nx = (b[1] - a[1]) / len, ny = -(b[0] - a[0]) / len;
      const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      if (inPoly([mid[0] + nx, mid[1] + ny], f.poly)) { nx = -nx; ny = -ny; }
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n, p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], q = [p[0] + nx * 40, p[1] + ny * 40];
        // the walking surface just outside: the highest floor there that is not a storey above. FX.1109: and of the same storey (its own level): a
        // floor plate over the floor of a storey below is not a step beside it (a tower plate over its podium read as a 30 m raised floor)
        let beside = null;
        for (const s of floors) if (s !== f && Math.abs((s.level ?? 0) - (f.level ?? 0)) < 1 && s.z1 <= f.z1 + 2000 && onSolid(s, q) && (!beside || s.z1 > beside.z1)) beside = s;
        let d, top, isSunk = false;
        if (beside) {
          d = Math.abs(f.z1 - beside.z1); top = Math.max(f.z1, beside.z1); isSunk = beside.z1 > f.z1;
        } else {
          // nothing drawn beside it: only a floor standing above its own level can be measured (down to the level)
          d = f.z1 - f.level; top = f.z1;
        }
        if (!(d > v.guardDrop + 0.5)) continue;
        if (accessed(p, top) || guarded(p, top)) continue;
        // the same edge from the other side (two drawn floors that share it) is told once
        if (seen.some((s) => Math.abs(s.top - top) < 60 && Math.hypot(s.p[0] - p[0], s.p[1] - p[1]) < 100 && s.by !== f.guid)) continue;
        seen.push({ p, top, by: f.guid });
        open += step; if (d > drop) drop = d;
        if (isSunk) { sunk++; other = other || beside.guid; } else { raised++; if (!beside) toLevel = true; else other = other || beside.guid; }
      }
    }
    if (open >= 300) out.push(mk('edges', sunk > raised ? 'edgesunk' : toLevel ? 'edgelevel' : 'edgeraised', 'act', f.guid, { name: f.name }, [mm('drop', drop), mm('openLength', open), mm('limit', v.guardDrop), mm('guard', v.guardHeight)], [f.guid, other]));
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------- 0.12 DOME.24: a way in, and a bedroom's window
/**
 * Which walls are outside walls: the file says so (`external`: Pset_WallCommon IsExternal, or an exterior wall type), or at least two of three
 * points along the wall have a closed room on one side and none on the other. A wall with a room on neither side is not called outside (we
 * cannot tell a fence from a partition), and a level with no closed rooms has only the file's word to go on. → Set of wall GlobalIds.
 * FX.1380: the file's word gives way when the rooms show the wall is inside (a room on both sides all along it): an interior wall drawn
 * with the default (exterior) wall type is not an outside wall. A courtyard, patio or terrace closed by walls is not such a room.
 */
export function outsideWalls(input) {
  const out = new Set(), rooms = new Map();
  for (const r of input.rooms || []) { if (!rooms.has(r.storey)) rooms.set(r.storey, []); rooms.get(r.storey).push(r); }
  const inRoom = (list, p) => list.some((r) => inPoly(p, r.poly) && !(r.holes || []).some((h) => inPoly(p, h)));
  for (const w of input.walls || []) {
    const list = rooms.get(w.storey);
    if (w.external === true && !insideByRooms(w, list, input.walls, inRoom)) { out.add(w.guid); continue; }
    if (w.external === true || !list || !(w.len > 0)) continue;
    const reach = w.t / 2 + 60;
    let hits = 0;
    const samples = w.len < 600 ? [0.5] : [0.25, 0.5, 0.75];
    for (const f of samples) {
      const s = w.len * f, p = wallPoint(w, s), q = wallPoint(w, Math.min(w.len, s + 5)), q0 = wallPoint(w, Math.max(0, s - 5));
      const dx = q[0] - q0[0], dy = q[1] - q0[1], l = Math.hypot(dx, dy) || 1, n = [-dy / l, dx / l];
      if (inRoom(list, [p[0] + n[0] * reach, p[1] + n[1] * reach]) !== inRoom(list, [p[0] - n[0] * reach, p[1] - n[1] * reach])) hits++;
    }
    if (hits >= Math.min(2, samples.length)) out.add(w.guid);
  }
  return out;
}
/** Names of closed spaces that are out of doors (English, Spanish, French, as typed): a wall beside one is not inside. */
const OPEN_AIR = /(^|[^\p{L}])(courtyard|light\s*-?\s*well|patio|terrace|terraza|terrasse|balcony|balc[oó]n|balcon|porch|deck|yard|garden|jard[ií]n|cour)(?![\p{L}])/iu;
/** FX.1380: a room (not an open-air one) on both sides at every sample along the wall. A sample whose probe stands in another wall (a T joint) is passed over. */
function insideByRooms(w, list, walls, inRoom) {
  if (!list || !(w.len > 0)) return false;
  const indoor = list.filter((r) => !OPEN_AIR.test((r.labels || [r.name]).filter(Boolean).join(' ')));
  const others = walls.filter((o) => o.guid !== w.guid && o.storey === w.storey);
  const inWall = (p) => others.some((o) => {
    const n = o.bulge ? 24 : 1;
    for (let i = 0; i < n; i++) if (segDist(p, wallPoint(o, o.len * i / n), wallPoint(o, o.len * (i + 1) / n)) <= o.t / 2 + 1) return true;
    return false;
  });
  const reach = w.t / 2 + 60;
  let both = 0;
  for (const f of w.len < 600 ? [0.5] : [0.2, 0.35, 0.5, 0.65, 0.8]) {
    const s = w.len * f, p = wallPoint(w, s), q = wallPoint(w, Math.min(w.len, s + 5)), q0 = wallPoint(w, Math.max(0, s - 5));
    const dx = q[0] - q0[0], dy = q[1] - q0[1], l = Math.hypot(dx, dy) || 1, n = [-dy / l, dx / l];
    const sides = [1, -1].map((k) => [p[0] + n[0] * reach * k, p[1] + n[1] * reach * k]), found = sides.map((c) => inRoom(indoor, c));
    if (found[0] && found[1]) both++;
    else if (!sides.some((c, i) => !found[i] && inWall(c))) return false;
  }
  return both > 0;
}
const WAY_IN = (o) => o.kind === 'door' || (o.kind === 'gap' && o.sillAbs <= 50 && o.height >= 1800);
/**
 * No way into the building: a building (the walls under one IfcBuilding; one group when the file does not say) with outside walls, and not one door
 * (or full-height gap) in any of them. A door that is not on a BimCraft wall (another program's, an add-on's) is counted as a way in, because we do
 * not know which wall it is in. A building with no outside wall we can find, or with no walls, is not judged.
 */
export function entryChecks(input) {
  const out = [], outside = outsideWalls(input), walls = input.walls || [];
  const groups = new Map();
  for (const w of walls) { const k = w.building ?? ''; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(w); }
  const strangers = (input.doorPoints || []);
  for (const [b, list] of groups) {
    const mine = list.filter((w) => outside.has(w.guid));
    if (!mine.length) continue;
    const guids = new Set(mine.map((w) => w.guid)), storeys = new Set(list.map((w) => w.storey));
    const has = (input.openings || []).some((o) => guids.has(o.wall) && WAY_IN(o)) || strangers.some((d) => storeys.has(d.storey));
    if (has) continue;
    out.push(mk('openings', 'nodoorin', 'act', 'b' + b, { name: list[0].buildingName || '' }, [{ id: 'outsideWalls', value: mine.length, unit: 'count' }], mine.slice(0, 12).map((w) => w.guid), mine[0].storey));
  }
  return out;
}
/** Words that name a bedroom in an IfcSpace's number, name, long name or object type. English only. */
export function isBedroomName(...texts) {
  const s = texts.filter(Boolean).join(' ');
  if (/\b(bed\s*-?\s*rooms?|bedrooms?|bdrms?)\b/i.test(s)) return true;
  if (!/\b(master|br\s*-?\s*\d*|bed\s*\d+)\b/i.test(s)) return false;
  return !/\b(bath(room)?s?|closet|wic|toilet|wc|ensuite|en-suite|hall(way)?|lobby|laundry|garage|corridor)\b/i.test(s);
}
/**
 * A bedroom with no window in an outside wall that bounds it. The window must be on the stretch of wall that borders the room. A door to the
 * outside is not a window; sill height and clear opening are not looked at (the file has the window's size, not whether a person can climb out).
 */
export function bedroomChecks(input) {
  const out = [], outside = outsideWalls(input), byGuid = new Map((input.walls || []).map((w) => [w.guid, w]));
  let n = 0;
  for (const r of input.rooms || []) {
    if (!isBedroomName(...(r.labels || [r.name]))) continue;
    n++;
    const rings = [r.poly, ...(r.holes || [])], near = (p, d) => rings.some((g) => ringDist(p, g) <= d);
    const ok = (input.openings || []).some((o) => {
      const w = byGuid.get(o.wall);
      if (!w || o.kind !== 'window' || w.storey !== r.storey || !outside.has(w.guid)) return false;
      return [0.25, 0.5, 0.75].some((f) => near(wallPoint(w, o.offset + o.width * f), w.t / 2 + 40));
    });
    if (!ok) out.push(mk('rooms', 'bedwindow', 'act', r.storey + ':' + Math.round(r.poly[0][0]) + ',' + Math.round(r.poly[0][1]), { name: r.name }, [{ id: 'area', value: r.area / 1e6, unit: 'm2' }], [r.guid, ...(r.walls || [])], r.storey));
  }
  return { findings: out, counted: n };
}

export function runDesignChecks(input, limits = {}) {
  const { values: v, from } = cleanLimits(limits);
  const rooms = roomChecks(input, v), beds = bedroomChecks(input), doors = doorClearFindings(input, v), tiles = ceilingTerminalFindings(input, v);
  // Beam bearing keeps its own figures, in the model (beam-bearing.js)
  const seats = input.bearing ? bearingFindings(input.bearing, cleanBearing(input.bearing.raw, input.bearing.imperial)) : { findings: [], free: [], counted: 0 };
  // Against the drawing keeps its own figures, in the model (off-drawing.js)
  const off = input.offDrawing ? offDrawingFindings(input.offDrawing, cleanOffDrawing(input.offDrawing.raw)) : { findings: [], counted: { walls: 0, columns: 0, levels: 0 }, skipped: { levels: 0, elements: 0, curved: 0 } };
  const shell = input.shell ? outsideShell(input.shell, v.shellTol, { wall: (x) => shellSay('dc.shell.word.wall'), atWall: (name) => shellSay('dc.f.shell.wall', { wall: name }) }) : { findings: [], counted: 0 };   // 0.16 MW.1586
  const findings = [...shell.findings, ...off.findings, ...openingChecks(input, v), ...entryChecks(input), ...rooms.findings, ...beds.findings, ...stairChecks(input, v), ...stairLevelChecks(input), ...edgeChecks(input, v), ...seats.findings, ...doors.findings, ...tiles.findings];
  for (const f of findings) f.basis = f.basis || basisOf(f.kind, from);   // 0.14 MW.595
  findings.sort((a, b) => (a.level === b.level ? 0 : a.level === 'act' ? -1 : 1));
  const shaped = new Set((input.walls || []).filter((w) => w.shaped).map((w) => w.guid));
  return {
    findings,
    freeEnds: seats.free,
    offDrawing: { counted: off.counted, skipped: off.skipped },
    counted: { beams: seats.counted, openings: (input.openings || []).filter((o) => o.kind !== 'gap').length, rooms: rooms.counted, bedrooms: beds.counted, stairs: (input.stairs || []).length, ramps: (input.ramps || []).length, floors: (input.slabs || []).filter((s) => s.edge).length, doors: doors.counted.doors, doorThings: doors.counted.things, ceilingTerminals: tiles.counted, shellParts: shell.counted },
    skipped: [{ kind: 'shapedwall', n: (input.openings || []).filter((o) => shaped.has(o.wall) && o.kind !== 'gap').length }].filter((x) => x.n),
  };
}

// ---------------------------------------------------------------------------------------------- Fixtures against a table (MW.1259)
// The person's own table (kind, level or All, wanted) against the fixtures found in the model. No code table is built in: every number is theirs.
export const FIXTURE_KINDS = ['toilet', 'basin', 'shower', 'bath', 'sink', 'urinal', 'fountain'];
export const FIXTURE_TEXT_MAX = 20000;
const FIXTURE_ROLE = { wc: 'toilet', basin: 'basin', shower: 'shower', bath: 'bath', sink: 'sink' };
/** The words a table line may name a kind by (a plural s is allowed). */
const KIND_NAMES = { toilet: 'toilet', wc: 'toilet', basin: 'basin', washbasin: 'basin', lavatory: 'basin', shower: 'shower', bath: 'bath', bathtub: 'bath', sink: 'sink', urinal: 'urinal', 'drinking fountain': 'fountain', fountain: 'fountain' };   // i18n-ignore: words a typed table line may use (data)
const kindNamed = (s) => { const k = String(s).toLowerCase().replace(/\s+/g, ' ').trim(); return KIND_NAMES[k] || KIND_NAMES[k.replace(/s$/, '')] || null; };
const SANITARY_TYPE = { TOILETPAN: 'toilet', WASHHANDBASIN: 'basin', SHOWER: 'shower', BATH: 'bath', SINK: 'sink', URINAL: 'urinal' };

/** What fixture a piece is: the person's mark first, then its family, then whole words of its name, then the class's own type. null = not one. */
export function fixtureKindOf(piece, marks = {}) {
  const marked = marks && piece.guid ? marks[piece.guid] : undefined;
  if (marked) return FIXTURE_ROLE[roleOf(piece, marks)] || null;
  const byFamily = FIXTURE_ROLE[roleOf({ family: piece.family }, {})];
  if (byFamily) return byFamily;
  const text = ' ' + wordsOf(piece.name, piece.label, String(piece.family || '').replace(/^generic:/, '')).join(' ') + ' ';
  for (const [kind, words] of Object.entries(FIXTURE_WORDS)) if (words.some((w) => text.includes(' ' + w + ' '))) return kind;
  const role = roleOf(piece, {});
  if (role) return FIXTURE_ROLE[role] || null;
  return SANITARY_TYPE[piece.sanitary] || null;
}

/**
 * The typed table: one line 'kind, level, wanted' (comma, semicolon or tab; a header line allowed; level All or empty = every level).
 * → { rows: [{ line, kind, level ('' = every level), wanted }], errors: [{ line, code: 'parts' | 'kind' | 'wanted', text }] }
 */
export function fixtureTable(text) {
  const rows = [], errors = [];
  let first = true;
  String(text || '').slice(0, FIXTURE_TEXT_MAX).split(/\r\n|\r|\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (!line) return;
    const sep = line.includes('\t') ? '\t' : line.includes(';') ? ';' : ',';
    const parts = line.split(sep).map((x) => x.trim());
    while (parts.length > 3 && parts[parts.length - 1] === '') parts.pop();
    const header = first && parts.length >= 2 && !kindNamed(parts[0]) && !/^\d+$/.test(parts[parts.length - 1]);
    first = false;
    if (header) return;
    const bad = (code) => errors.push({ line: i + 1, code, text: line.slice(0, 120) });
    if (parts.length < 3) return bad('parts');
    const kind = kindNamed(parts[0]), wanted = parts[parts.length - 1], level = parts.slice(1, -1).join(sep === '\t' ? ' ' : sep + ' ').trim();
    if (!kind) return bad('kind');
    if (!/^\d{1,6}$/.test(wanted)) return bad('wanted');
    rows.push({ line: i + 1, kind, level: /^all$/i.test(level) ? '' : level, wanted: Number(wanted) });
  });
  return { rows, errors };
}

/** pieces: [{ guid, family, name, sanitary?, storey, level (name) }] → [{ kind, level, storey, guid }] */
export function fixtureCount(pieces = [], marks = {}) {
  const out = [];
  for (const p of pieces) { const kind = fixtureKindOf(p, marks); if (kind) out.push({ kind, level: p.level || '', storey: p.storey ?? null, guid: p.guid }); }
  return out;
}

/**
 * → { lines: [{ line, kind, level, wanted, found, diff, guids, storey, noLevel }], unnamed: [{ kind, level, storey, found, guids }] }
 * levels = [{ storey, name }]; a level is matched by name without regard to case. unnamed: the fixtures no line of the table counts.
 */
export function fixtureCompare(rows, found, levels = []) {
  const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
  const lines = rows.map((r) => {
    const mine = found.filter((f) => f.kind === r.kind && (r.level === '' || same(f.level, r.level)));
    const lv = r.level === '' ? null : levels.find((l) => same(l.name, r.level));
    return { ...r, found: mine.length, diff: mine.length - r.wanted, guids: mine.map((f) => f.guid), storey: lv ? lv.storey : null, noLevel: r.level !== '' && !lv };
  });
  const rest = new Map();
  for (const f of found) {
    if (rows.some((r) => r.kind === f.kind && (r.level === '' || same(f.level, r.level)))) continue;
    const k = f.kind + '|' + f.level;
    if (!rest.has(k)) rest.set(k, { kind: f.kind, level: f.level, storey: f.storey, found: 0, guids: [] });
    const g = rest.get(k); g.found++; g.guids.push(f.guid);
  }
  return { lines, unnamed: [...rest.values()] };
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * quantity-schedules.js — floors, finishes and the wall types' takeoff data as schedules (booklet rows BK.84, BK.11, BK.40;
 * session bk-quantities-10). No DOM: bin/test-bimcraft.mjs --quantities runs it in Node. Every area is measured by the one
 * stated rule (quantities/rules.js, shared with the IFC Qto values and TakeoffCraft) and shown as gross, deductions and net;
 * each schedule carries the rule as its `note`. The shape of a schedule is model-schedule.js's ({ head, rows, nums, total, note }).
 *
 *   floorInputs(w, snap, loopsFor)   → [{ id, storey, kind, source 'room' | 'building' | 'drawn', thickness, outer, holes: [mm²] }]
 *   ceilingInputs(w, snap, loopsFor) → [{ id, storey, outer, holes }]
 *   grossSideReader(w)               → sideOf(wall): the IFC GrossSideArea of a shaped wall (mm²), null for a plain one
 *   readQtoAreas(w, id, name)        → { quantity name: mm² } of the element's quantity set (areas only), or null
 *   quantitySchedules(snap, { floors, ceilings, sideOf, matName, fmtLen, fmtArea, t, unit, countBy }) → { floors, finishes, walltakeoff }
 *   wallTypeAmounts(snap, { sideOf, countBy, measure }) → [{ key, name, data, n, length, gross, deductions, net, amount, masonry }]   one row per wall type in use
 *
 * 0.10 BK.42 (bk-measure-10): the project's measurement method.
 *   measureCtx(snap, method, t) → { method, rules: { quantity: rule in mm² }, cuts, note(quantity), line, masonryNote } | null for the
 *     CadCraft default (null = everything measures as before BK.42). Hand it on as `measure` to schedules() and quantitySchedules().
 *   Bricks or blocks and mortar (quantities/masonry.js) are counted for every wall type whose takeoff data has a unit length and
 *   height, under any method: `masonry` on a wallTypeAmounts row, three more columns in the takeoff schedule.
 */
import { loopAt, ceilingLoop, inPoly, area as loopArea } from './model-rooms.js';
import { readDrawnFloors } from './model-floors.js';
import { bbLayout } from './beam-block.js';   // 0.13 MW.108
import { readFalls, fallsOf } from './floor-falls-model.js';   // 0.14 MW.152
import { ratioText } from './floor-falls.js';
import { readRegions, rgQuantities } from './res-terrain-regions.js';   // MW.1655: the ground regions
import { noonSun, needed as shadeNeeded, wallOutAzimuth } from './sunshade.js';   // 0.13 MW.113
import { wallType, typeName } from './model-walls.js';
import { val } from './ifc-util.js';
import { wallSideOf } from './model-schedule.js';
import { outlineArea, finishFaces, addMeasures } from './quantities/rules.js';
import { rateAmount, unitText, mortarText, rateText, amountText } from './quantities/typedata.js';
import { deductionsOf } from './slab-openings.js';   // 0.10 (bk-tools-a-10): what shafts and vertical openings take out of a floor or a ceiling
import { junctionCuts } from './quantities/junctions.js';
import { masonryOf, lintelsOf, LINTEL_BEARING } from './quantities/masonry.js';
import { isDefault, methodRule, methodRuleText, methodLine, methodMasonry, methodMasonryText, revealsOf, QUANTITIES } from './quantities/methods.js';
import { MM } from './quantity-method.js';
import { lenFor, unitOfMark } from './object-units.js';   // 0.13 MU.3: units per object

/** The words of a method through the app's language file: methods.js TEXT keys live under 'qty.m.'; the default's rules under 'qty.rule.'. */
export const methodWords = (t) => (key, params) => (key.startsWith('default.') ? t('qty.rule.' + key.slice(8)) : t('qty.m.' + key, params));
/** Where the walls of each level meet (quantities/junctions.js), for the methods that do not measure every wall on its full centre line. */
export function wallCuts(walls) {
  const by = new Map(), out = new Map();
  for (const w of walls || []) { if (!by.has(w.storey)) by.set(w.storey, []); by.get(w.storey).push({ id: w.id, a: w.a, b: w.b, t: w.t, height: w.height, curved: !!w.bulge }); }
  for (const list of by.values()) for (const [id, c] of junctionCuts(list)) out.set(id, c);
  return out;
}
export function measureCtx(snap, method, t) {
  if (isDefault(method)) return null;
  const tr = methodWords(t);
  const rules = Object.fromEntries(QUANTITIES.map((q) => [q, methodRule(method, q, MM)]));
  const needCuts = rules['wall.side'].junction !== 'centre' || rules['finish.wall'].junction !== 'centre';
  const line = methodLine(method, tr);
  return { method, rules, cuts: needCuts ? wallCuts(snap.walls) : new Map(), line, note: (q) => line + ' ' + methodRuleText(method, q, tr), masonry: methodMasonry(method), masonryNote: methodMasonryText(method, tr) };
}

const absArea = (poly) => Math.abs(loopArea(poly));

export function floorInputs(w, snap, loopsFor) {
  const out = [];
  for (const f of snap.derived?.floors || []) {
    const L = loopsFor(f.storey);
    const loop = L && loopAt(f.mode === 'building' ? L.outlines : L.rooms, f.seed);
    if (!loop) continue;
    out.push({ id: f.id, guid: f.guid, storey: f.storey, kind: f.kind, source: f.mode === 'building' ? 'building' : 'room', thickness: f.thickness, outer: absArea(loop.poly), holes: [...(loop.holes || []).map(absArea), ...deductionsOf(w, f.id)] });
  }
  for (const f of readDrawnFloors(w)) out.push({ id: f.id, guid: f.guid, storey: f.storey, kind: f.kind, source: 'drawn', use: f.use, thickness: f.thickness, outer: absArea(f.points), holes: [...(f.openings || []).map((o) => absArea(o.points)), ...deductionsOf(w, f.id)] });
  return out;
}
/** 0.13 MW.108: the beam-and-block floors (derived and drawn) with their layout: [{ id, storey, name, area, lay, frame }]. */
export function beamblockInputs(w, snap, loopsFor) {
  const out = [];
  const add = (id, storey, name, poly, holes, frame, guid = '') => { const lay = bbLayout(poly, holes, frame); if (!lay.error) out.push({ id, guid, storey, name, frame, lay, area: lay.area }); };
  for (const f of snap.derived?.floors || []) {
    if (f.frame?.construction !== 'beamblock') continue;
    const L = loopsFor(f.storey), loop = L && loopAt(f.mode === 'building' ? L.outlines : L.rooms, f.seed);
    if (loop) add(f.id, f.storey, '', loop.poly, loop.holes || [], f.frame, f.guid);
  }
  for (const f of readDrawnFloors(w)) if (f.frame?.construction === 'beamblock') add(f.id, f.storey, '', f.points, f.openings.map((o) => o.points), f.frame, f.guid);
  return out;
}
/** 0.14 MW.152: the floors by outline that carry a finish with falls: [{ id (the floor's), storey, name, fall, points, channels, atDrain, thickest, area, volume }]. */
export function floorFallsInputs(w) {
  const list = readFalls(w);
  if (!list.length) return [];
  const floors = readDrawnFloors(w);
  return list.map((x) => {
    const f = floors.find((y) => y.guid === x.host);
    if (!f) return null;
    const line = w.api.GetLine(w.mid, f.id, false), s = fallsOf(f, x.falls).stats;
    const h = x.falls.mode === 'heights', n = h ? 0 : x.falls.drains.filter((d) => d.kind === 'point').length;
    return { id: f.id, guid: f.guid, storey: f.storey, name: String(val(line.Tag) || val(line.Name) || ''), fall: x.falls.fall, points: n, channels: h ? 0 : x.falls.drains.length - n, heightPoints: h ? x.falls.points.length : 0, atDrain: s.atDrain, thickest: s.thickest, area: s.area, volume: s.volume };
  }).filter(Boolean);
}
/** MW.1655: the ground's regions: [{ id, guid, name, kind, material, area (mm²), slope (mm² | null), volume (mm³) }]. */
export function regionInputs(w) {
  return readRegions(w).map((rg) => { const q = rgQuantities(w, rg); return { id: rg.id, guid: rg.guid, name: rg.name, kind: rg.kind, material: rg.material, area: q.area * 1e6, slope: q.area3d === null ? null : q.area3d * 1e6, volume: q.volume * 1e9 }; });
}
export function ceilingInputs(w, snap, loopsFor) {
  const out = [];
  for (const c of snap.derived?.ceilings || []) {
    const L = loopsFor(c.storey);
    const loop = L && ceilingLoop(c, L);
    if (loop) out.push({ id: c.id, guid: c.guid, storey: c.storey, outer: absArea(loop.poly), holes: [...(loop.holes || []).map(absArea), ...deductionsOf(w, c.id)] });
  }
  return out;
}

/** The areas of an element's quantity set as the file holds them (IFC areas are in m²) → mm². */
export function readQtoAreas(w, id, name) {
  const d = w.defNamed(id, name);
  if (!d) return null;
  const out = {};
  for (const h of d.line.Quantities || []) {
    const q = w.api.GetLine(w.mid, h.value, false);
    if (q?.AreaValue === undefined || q.AreaValue === null) continue;
    out[val(q.Name)] = Number(val(q.AreaValue)) * 1e6;
  }
  return out;
}
/** A shaped wall's face is not length × height: its gross side area is the one its body gave the file. */
export function grossSideReader(w) {
  return (wall) => {
    if (!wall.shape) return null;
    let q = null;
    try { q = readQtoAreas(w, wall.id, 'Qto_WallBaseQuantities'); } catch (e) { q = null; }
    return q && q.GrossSideArea > 0 ? q.GrossSideArea : null;
  };
}

const keep = (snap, countBy) => {
  const away = (x, re) => countBy !== 'drawn' && snap.reported?.get(x.id) && !re.test(snap.reported.get(x.id).cls);
  return { walls: snap.walls.filter((w) => !away(w, /^IfcWall/)), openings: snap.openings.filter((o) => !away(o, /^Ifc(Door|Window)/)) };
};
const typeOf = (w) => w.assembly || wallType(w.typeKey);
const nameOf = (w) => { const ty = typeOf(w); return ty ? typeName(ty) : (w.typeName || w.typeKey || ''); };

export function wallTypeAmounts(snap, { sideOf = null, countBy = 'reported', measure = null } = {}) {
  const { walls, openings } = keep(snap, countBy);
  const by = new Map();
  for (const w of walls) {
    if (!by.has(w.typeKey)) by.set(w.typeKey, { key: w.typeKey, name: nameOf(w), data: typeOf(w)?.takeoff || null, layers: typeOf(w)?.layers || [], n: 0, length: 0, sides: [], lintelOpenings: [] });
    const g = by.get(w.typeKey);
    g.n++; g.length += w.len; g.sides.push(wallSideOf(w, openings, sideOf, measure));
    // the openings that need a lintel: doors and windows of the wall, and its wall openings (a round one gets none; one with its own lintel uses it)
    if (g.data?.unit) g.lintelOpenings.push(...openings.filter((o) => o.wall === w.id).map((o) => ({ id: o.id, width: o.width })), ...(w.holes || []).filter((h) => !h.from).map((h) => ({ id: h.id, width: h.width, lintel: h.lintel || null, round: h.kind === 'circle' })));
  }
  return [...by.values()].map((g) => {
    const m = addMeasures(g.sides);
    // BK.42: bricks or blocks and mortar from the unit size and joint, on the NET area of the wall face (quantities/masonry.js)
    const masonry = g.data ? masonryOf({ data: g.data, layers: g.layers, netArea: m.net, waste: measure?.masonry?.wastePct != null ? { pct: measure.masonry.wastePct } : null, allowance: measure?.masonry?.allowancePct || 0 }) : null;
    const lintels = masonry ? lintelsOf(g.lintelOpenings, { bearing: measure?.masonry?.lintelBearing ?? LINTEL_BEARING }) : null;
    return { key: g.key, name: g.name, data: g.data, n: g.n, length: g.length, gross: m.gross, deductions: m.deductions, net: m.net, masonry, lintels,
      amount: g.data?.rate ? rateAmount(g.data.rate, { netArea: m.net, length: g.length, count: g.n, units: masonry?.unitsOrder || 0, mortar: masonry?.mortar || 0 }) : null };
  }).sort((a, b) => a.name.localeCompare(b.name));
}

export function quantitySchedules(snap, { floors = [], ceilings = [], stretch = [], beamblock = [], floorfalls = [], groundregions = [], sideOf = null, matName = null, fmtLen, fmtArea, t, unit = '', countBy = 'reported', measure = null, metric = true }) {
  const R = (q) => measure?.rules?.[q] || null;
  const noteOf = (q) => (measure ? measure.note(q) : t('qty.rule.' + q));
  const H = (s) => (unit ? s + ' (' + unit + ')' : s);
  const levelName = (id) => snap.levels.find((l) => l.id === id)?.name || '';
  const levelIx = (id) => snap.levels.findIndex((l) => l.id === id);
  const G = t('model.sch.grossarea'), D = t('model.sch.deductions'), N = t('model.sch.netarea'), TOTAL = t('model.sch.total');
  const { walls, openings } = keep(snap, countBy);
  // 0.13 MU.3: a length about one element is written in its units; a total of several in theirs when they are all the same
  const lenOf = lenFor(snap.ownUnits, unitOfMark(unit), fmtLen), allWalls = walls.map((w) => w.id);

  // MW.375: what cutting solids take right through a floor (mm²) is one more deduction
  const less = (m, a = 0) => (a > 0 ? { ...m, deductions: m.deductions + Math.min(a, m.net), net: m.net - Math.min(a, m.net) } : m);
  // ---- floors: one row a floor
  const fl = floors.map((f) => ({ f, m: less(outlineArea(f.outer, f.holes, R('floor')), f.cutArea) })).sort((a, b) => levelIx(a.f.storey) - levelIx(b.f.storey) || a.f.id - b.f.id);
  const flSum = addMeasures(fl.map((x) => x.m));
  const floorSch = {
    title: t('qty.sch.floors'),
    head: [t('model.level'), t('qty.sch.floor'), H(t('model.prop.thickness')), G, D, N],
    rows: fl.map(({ f, m }) => [levelName(f.storey), t('qty.floor.' + (f.kind === 'concrete' ? 'concrete' : 'wood')) + ' (' + t('qty.floor.src.' + f.source) + ')', lenOf([f.id])(f.thickness), fmtArea(m.gross), fmtArea(m.deductions), fmtArea(m.net)]),
    nums: fl.map(({ m }) => [m.gross, m.deductions, m.net]),
    ids: fl.map(({ f }) => f.id),
    total: [TOTAL, '', '', fmtArea(flSum.gross), fmtArea(flSum.deductions), fmtArea(flSum.net)],
    note: noteOf('floor'), rule: 'floor',
  };

  // ---- finishes: each finish layer of a wall type covers one face of each wall of that type; ceilings by their outline
  const fin = new Map();
  const REV = !!R('finish.wall')?.reveals.measured;
  for (const w of walls) {
    const ty = typeOf(w);
    if (!ty) continue;
    const side = wallSideOf(w, openings, sideOf, measure, 'finish.wall');
    // BK.42: the returns of the finish into the openings it is deducted for, when the method measures them (depth: half the wall)
    const rv = REV ? revealsOf({ openings: openings.filter((o) => o.wall === w.id), depth: w.t / 2, rule: R('finish.wall') }) : null;
    for (const face of finishFaces(ty.layers)) {
      const name = (matName && matName(ty.layers[face.index])) || face.mat;
      const k = name + '|' + face.side;
      if (!fin.has(k)) fin.set(k, { name, on: t('qty.fin.on.' + face.side), n: 0, sides: [], ids: new Set(), ra: 0, rl: 0 });
      const g = fin.get(k);
      g.n++; g.sides.push(side); g.ids.add(w.id);
      if (rv) { g.ra += rv.area; g.rl += rv.length; }
    }
  }
  const finRows = [...fin.values()].sort((a, b) => a.name.localeCompare(b.name) || a.on.localeCompare(b.on)).map((g) => ({ ...g, m: addMeasures(g.sides), ids: [...g.ids] }));
  if (ceilings.length) finRows.push({ name: t('model.ceiling'), on: t('qty.fin.on.ceiling'), n: ceilings.length, m: addMeasures(ceilings.map((c) => outlineArea(c.outer, c.holes, R('finish.ceiling')))), ids: ceilings.map((c) => c.id), ra: 0, rl: 0 });
  const finSum = addMeasures(finRows.map((r) => r.m));
  const finSch = {
    title: t('qty.sch.finishes'),
    head: [t('qty.sch.finish'), t('qty.sch.on'), t('qty.sch.faces'), G, D, N, ...(REV ? [t('qty.sch.reveals.area'), H(t('qty.sch.reveals.length'))] : [])],
    rows: finRows.map((r) => [r.name, r.on, String(r.n), fmtArea(r.m.gross), fmtArea(r.m.deductions), fmtArea(r.m.net), ...(REV ? [fmtArea(r.ra), lenOf(r.ids)(r.rl)] : [])]),
    nums: finRows.map((r) => [r.n, r.m.gross, r.m.deductions, r.m.net, ...(REV ? [r.ra, r.rl] : [])]),
    ids: finRows.map((r) => r.ids),
    total: [TOTAL, '', String(finRows.reduce((s, r) => s + r.n, 0)), fmtArea(finSum.gross), fmtArea(finSum.deductions), fmtArea(finSum.net), ...(REV ? [fmtArea(finRows.reduce((s, r) => s + r.ra, 0)), lenOf(finRows.flatMap((r) => r.ids))(finRows.reduce((s, r) => s + r.rl, 0))] : [])],
    note: measure ? measure.note('finish.wall') + ' ' + t('qty.rule.finish.ceiling.lead') + ' ' + methodRuleText(measure.method, 'finish.ceiling', methodWords(t))
      : t('qty.rule.finish.wall') + ' ' + t('qty.rule.finish.ceiling.lead') + ' ' + t('qty.rule.finish.ceiling'), rule: 'finish.wall',
  };

  const lenU = (mm) => fmtLen(mm) + (unit ? ' ' + unit : '');   // inside a text cell a length says its unit (the column header cannot)
  // ---- the wall types' takeoff data (BK.40): what was entered once on the type, and its rate times the measured quantity
  const ta = wallTypeAmounts(snap, { sideOf, countBy, measure });
  // BK.42: units per area of one leaf, the units to order and the mortar volume, for the types whose unit has a length and a height
  const whole = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const fmtVol = (mm3) => (metric ? (mm3 / 1e9).toFixed(3) + ' m³' : (mm3 / 28316846.592).toFixed(2) + ' ft³');
  const per = (ms) => (metric ? ms.perM2 : ms.perFt2).toFixed(2);
  const MS = (r) => (r.masonry ? [per(r.masonry), whole(r.masonry.unitsOrder) + (r.masonry.wastePct > 0 ? ' ' + t('qty.ms.withwaste', { pct: String(Math.round(r.masonry.wastePct * 100) / 100) }) : ''), r.masonry.mortar === null ? '' : fmtVol(r.masonry.mortar)] : ['', '', '']);
  const anyMs = ta.filter((r) => r.masonry);
  const curs = [...new Set(ta.filter((r) => r.amount !== null).map((r) => r.data.rate.currency))];
  const anyLintel = ta.some((r) => r.lintels && r.lintels.count > 0);   // two more columns, only when a wall type with unit data has an opening to span
  const ofType = (key) => walls.filter((w) => w.typeKey === key).map((w) => w.id), lenT = lenFor(snap.ownUnits, unitOfMark(unit), lenU);   // MU.3: one line per type: its walls' units when they all have the same ones
  const takeoffSch = {
    title: t('qty.sch.walltakeoff'),
    head: [t('model.wall.type'), t('qty.to.unit'), t('qty.to.mortar'), t('model.sch.count.h'), H(t('model.prop.length')), N, t('qty.to.rate'), t('qty.to.amount'), t(metric ? 'qty.ms.perm2' : 'qty.ms.perft2'), t('qty.ms.units'), t('qty.ms.mortar'), ...(anyLintel ? [t('qty.ms.lintels'), H(t('qty.ms.lintellength'))] : [])],
    rows: ta.map((r) => [r.name, unitText(r.data, lenT(ofType(r.key))), mortarText(r.data, lenT(ofType(r.key))), String(r.n), lenOf(ofType(r.key))(r.length), fmtArea(r.net), rateText(r.data?.rate), r.amount === null ? '' : amountText(r.amount, r.data.rate.currency), ...MS(r), ...(anyLintel ? [r.lintels ? String(r.lintels.count) : '', r.lintels ? lenOf(ofType(r.key))(r.lintels.length) : ''] : [])]),
    nums: ta.map((r) => [r.n, r.length, r.net, r.amount, r.masonry ? r.masonry.unitsOrder : null, r.masonry ? r.masonry.mortar : null, r.lintels ? r.lintels.count : null, r.lintels ? r.lintels.length : null]),
    masonry: ta.map((r) => r.masonry),
    keys: ta.map((r) => r.key),
    total: [TOTAL, '', '', String(ta.reduce((s, r) => s + r.n, 0)), lenOf(allWalls)(ta.reduce((s, r) => s + r.length, 0)), fmtArea(ta.reduce((s, r) => s + r.net, 0)), '',
      curs.length === 1 ? amountText(Math.round(ta.reduce((s, r) => s + (r.amount || 0), 0) * 100) / 100, curs[0]) : (curs.length > 1 ? t('qty.to.mixed') : ''),
      '', anyMs.length ? whole(anyMs.reduce((s, r) => s + r.masonry.unitsOrder, 0)) : '', anyMs.some((r) => r.masonry.mortar !== null) ? fmtVol(anyMs.reduce((s, r) => s + (r.masonry.mortar || 0), 0)) : '', ...(anyLintel ? [String(ta.reduce((s, r) => s + (r.lintels?.count || 0), 0)), lenOf(allWalls)(ta.reduce((s, r) => s + (r.lintels?.length || 0), 0))] : [])],
    note: t('qty.to.note') + ' ' + t('qty.ms.note') + (anyMs.some((r) => r.masonry.assumedLeaves) ? ' ' + t('qty.ms.assumed') : '') + (anyLintel ? ' ' + t('qty.ms.lintelnote', { bearing: fmtLen(measure?.masonry?.lintelBearing ?? LINTEL_BEARING) }) : '') + ' ' + (measure ? measure.masonryNote : t('qty.m.masonry.count')) + ' ' + noteOf('wall.side'), rule: 'wall.side',
  };
  // ---- MW.55 stretch ceilings: one row a ceiling (stretch-read.js stretchTakeoff); the rules are in stretch-ceiling.js
  const st = stretch.filter((x) => x.lay).sort((a, b) => levelIx(a.c.storey) - levelIx(b.c.storey) || a.c.id - b.c.id);
  const roomOf = (x) => (snap.derived?.spaces || []).find((r) => r.storey === x.c.storey && Array.isArray(r.seed) && inPoly(r.seed[0], r.seed[1], x.loop.poly));
  const roomName = (x) => { const r = roomOf(x); return r ? [r.number, r.name].filter(Boolean).join(' ') : ''; };
  const sNums = st.map((x) => [x.lay.strips.length, x.lay.seamLength, x.lay.filmArea, x.lay.perimeter, x.lay.bars, x.lay.inside, x.lay.outside, x.platforms, x.finished]);
  const sSum = (j) => sNums.reduce((n, r) => n + r[j], 0);
  const stretchSch = {
    title: t('qty.sch.stretch'),
    head: [t('model.level'), t('qty.st.room'), t('qty.st.strips'), H(t('qty.st.seams')), t('qty.st.film'), H(t('qty.st.profile')), t('qty.st.bars'), t('qty.st.inside'), t('qty.st.outside'), t('qty.st.platforms'), H(t('qty.st.finished'))],
    rows: st.map((x, i) => { const f = lenOf([x.c.id]); return [levelName(x.c.storey), roomName(x), String(sNums[i][0]), f(sNums[i][1]), fmtArea(sNums[i][2]), f(sNums[i][3]), String(sNums[i][4]), String(sNums[i][5]), String(sNums[i][6]), String(sNums[i][7]), f(sNums[i][8])]; }),
    nums: sNums,
    ids: st.map((x) => x.c.id),
    total: [TOTAL, '', String(sSum(0)), lenOf(st.map((x) => x.c.id))(sSum(1)), fmtArea(sSum(2)), lenOf(st.map((x) => x.c.id))(sSum(3)), String(sSum(4)), String(sSum(5)), String(sSum(6)), String(sSum(7)), ''],
    note: t('qty.st.note'), rule: 'stretch',
  };
  // ---- MW.108 beam-and-block floors: one row a floor; a second table of beams by length to order over the project (beam-block.js)
  const bb = beamblock.slice().sort((a, b) => levelIx(a.storey) - levelIx(b.storey) || a.id - b.id);
  const m3 = (v) => (Math.round(v / 1e6) / 1000).toFixed(3);
  const bNums = bb.map((x) => [x.area, x.lay.beamCount, x.lay.beamLength, x.lay.blocksWhole, x.lay.blocksCut, x.lay.toppingVolume]);
  const bSum = (j) => bNums.reduce((n, r) => n + r[j], 0);
  const beamblockSch = {
    title: t('qty.sch.beamblock'),
    head: [t('model.level'), t('qty.sch.floor'), N, t('qty.bb.col.beams'), H(t('qty.bb.col.beamlen')), t('qty.bb.col.whole'), t('qty.bb.col.cut'), t('qty.bb.col.top')],
    rows: bb.map((x, i) => [levelName(x.storey), t('floorframe.cons.beamblock'), fmtArea(bNums[i][0]), String(bNums[i][1]), lenOf([x.id])(bNums[i][2]), String(bNums[i][3]), String(bNums[i][4]), m3(bNums[i][5])]),
    nums: bNums, ids: bb.map((x) => x.id),
    total: [TOTAL, '', fmtArea(bSum(0)), String(bSum(1)), lenOf(bb.map((x) => x.id))(bSum(2)), String(bSum(3)), String(bSum(4)), m3(bSum(5))],
    note: t('qty.bb.note'), rule: 'beamblock',
  };
  const byLen = new Map();
  for (const x of bb) for (const b of x.lay.beamLengths) byLen.set(b.orderLength, (byLen.get(b.orderLength) || 0) + b.count);
  const lens = [...byLen.entries()].sort((a, b) => a[0] - b[0]);
  const withLen = (len) => bb.filter((x) => x.lay.beamLengths.some((b) => b.orderLength === len)).map((x) => x.id);
  const beamLensSch = {
    title: t('qty.bb.lengths'),
    head: [H(t('qty.bb.col.len')), t('qty.bb.col.count'), H(t('qty.bb.col.beamlen'))],
    rows: lens.map(([len, n]) => { const f = lenOf(withLen(len)); return [f(len), String(n), f(len * n)]; }),
    nums: lens.map(([len, n]) => [len, n, len * n]), ids: lens.map(([len]) => withLen(len)),
    total: [TOTAL, String(lens.reduce((n, [, c]) => n + c, 0)), lenOf(bb.map((x) => x.id))(lens.reduce((n, [l, c]) => n + l * c, 0))],
    note: t('qty.bb.note'), rule: 'beamblock',
  };
  // ---- MW.113 sunshades: one row for each window that carries one (noon of the longest day, sunshade.js)
  const shaded = (snap.openings || []).filter((o) => o.kind === 'window' && o.shade).sort((a, b) => levelIx(a.storey) - levelIx(b.storey) || a.wall - b.wall || a.offset - b.offset);
  const sunNums = [], sunInfo = shaded.map((o) => {
    const lat = Number.isFinite(o.shade.latitude) ? o.shade.latitude : snap.site?.lat;
    const wall = (snap.walls || []).find((x) => x.id === o.wall);
    if (!Number.isFinite(lat) || !wall) return null;
    const site = { lat, lon: snap.site?.lon ?? 0, north: snap.site?.north };
    const sun = noonSun(site);
    return { sun, need: shadeNeeded(o.shade, o, sun, wallOutAzimuth(wall, o.face, site)) };
  });
  const size = (o) => (o.shade.kind === 'canopy' ? o.shade.projection : o.shade.kind === 'louvres' ? o.shade.blade : o.shade.depth);
  const sunRows = shaded.map((o, i) => {
    const inf = sunInfo[i], n = inf?.need;
    const fill = n && n.fill !== undefined ? n.fill : null;
    sunNums.push([o.width, size(o), fill, inf ? inf.sun.altitude : null]);
    const yn = !n ? '' : n.reaches === null ? '' : n.reaches ? t('shade.yes') : t('shade.no');
    const f = lenOf([o.id]); return [o.mark || o.name || '', levelName(o.storey), t('shade.kind.' + o.shade.kind), f(o.width), f(size(o)), fill !== null ? f(fill) : (n && n.why === 'not-lit' ? t('shade.sch.notlit') : ''), yn, inf ? Math.round(inf.sun.altitude * 10) / 10 + '°' : ''];
  });
  const sunshadeSch = {
    title: t('shade.sch.title'),
    head: [t('shade.sch.mark'), t('model.level'), t('shade.kind'), H(t('model.ot.width')), H(t('shade.sch.size')), H(t('shade.sch.needed')), t('shade.sch.shaded'), t('shade.sch.sun')],
    rows: sunRows, nums: sunNums, ids: shaded.map((o) => o.id),
    total: [t('model.sch.count', { n: sunRows.length }), '', '', '', '', '', '', ''],
    note: t('shade.note'), rule: 'sunshades',
  };
  // ---- MW.152 floor falls: one row for each floor by outline that carries a finish with falls (floor-falls.js)
  const ff = floorfalls.slice().sort((a, b) => levelIx(a.storey) - levelIx(b.storey) || a.id - b.id);
  const ffNums = ff.map((x) => [x.atDrain, x.thickest, x.area, x.volume]);
  const ffSum = (j) => ffNums.reduce((n, r) => n + r[j], 0);
  const drainsText = (x) => [x.points ? t('falls.sch.npoint', { n: x.points }) : '', x.channels ? t('falls.sch.nchannel', { n: x.channels }) : '', x.heightPoints ? t('falls.sch.nheight', { n: x.heightPoints }) : ''].filter(Boolean).join(', ');
  const floorFallsSch = {
    title: t('falls.sch.title'),
    head: [t('qty.sch.floor'), t('model.level'), t('falls.sch.drains'), t('falls.fall'), H(t('falls.atdrain')), H(t('falls.thickest')), N, t('falls.volume')],
    rows: ff.map((x, i) => [x.name, levelName(x.storey), drainsText(x), ratioText(x.fall), lenOf([x.id])(ffNums[i][0]), lenOf([x.id])(ffNums[i][1]), fmtArea(ffNums[i][2]), fmtVol(ffNums[i][3])]),
    nums: ffNums, ids: ff.map((x) => x.id),
    total: [TOTAL, '', '', '', '', '', fmtArea(ffSum(2)), fmtVol(ffSum(3))],
    note: t('falls.note'), rule: 'floorfalls',
  };
  // ---- MW.1655 ground regions: one row for each region of the ground
  const gr = groundregions.slice().sort((a, b) => a.id - b.id);
  const grNums = gr.map((x) => [x.area, x.slope ?? x.area, x.volume]);
  const grSum = (j) => grNums.reduce((n, r) => n + r[j], 0);
  const regionsSch = {
    title: t('sched.title.groundregions'),
    head: [t('res.rg.name'), t('res.rg.kind'), t('res.rg.material'), t('res.rg.area'), t('sched.col.areaslope'), t('falls.volume')],
    rows: gr.map((x, i) => [x.name, t('res.rg.kind.' + x.kind), x.material, fmtArea(grNums[i][0]), fmtArea(grNums[i][1]), fmtVol(grNums[i][2])]),
    nums: grNums, ids: gr.map((x) => x.id),
    total: [TOTAL, '', '', fmtArea(grSum(0)), fmtArea(grSum(1)), fmtVol(grSum(2))],
    note: '', rule: 'groundregions',
  };
  return { floors: floorSch, finishes: finSch, walltakeoff: takeoffSch, stretch: stretchSch, beamblock: beamblockSch, beamlengths: beamLensSch, sunshades: sunshadeSch, floorfalls: floorFallsSch, groundregions: regionsSch };
}

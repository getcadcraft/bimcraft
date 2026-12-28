/* SPDX-License-Identifier: Apache-2.0 */
/**
 * furnish-model.js — furnish.js on a BimCraft model (0.8 EG.60, session bim_PART_2). No DOM: bin/test-bimcraft.mjs --furnish runs it in Node.
 *
 *   levelRooms(ed, storey) → [{ index, poly, holes, area, centroid }]      the rooms the walls enclose on a level (plan mm)
 *   roomOpenings(ed, storey) → { doors: [{ x, y, w, h }], windows: [{ x, y, w, sill }] }    middles of the openings in the level's walls
 *   furnishPlan(ed, { storey, room, at, kind, pieces }) → { room, kind, placements, skipped, problems }
 *       room = the index in levelRooms, or at = [x, y] (the room containing that point); no kind = guessed from the room's size
 *       (guessKind) — only a guess: the person says which kind in the dialog
 *   furnishOp(storey, placements) → op for IfcEditor.modelChange   all pieces as ONE undo step (family-ops.js placeFamilies)
 *   placedFurniture(ed, storey, room) → [{ id, ids, family, kind, name, x, y, rot, w, d, h, label }]   furniture standing in the room (0.13 MW.64): the instance's box in plan
 *   fitCheckRoom(ed, { storey, room, walk, clearances }) → { room, rows, ok, walk, pieces, problems } | { error }     fitWhatIf(…, { w, d, h, family }) → willItFit's answer     fitWhatIfSteps(…) the same as a generator (a page runs it in slices)
 *   guessKind(area_m2) → 'bath' | 'office' | 'bedroom' | 'living'
 */
import { ModelWriter } from './model-write.js';
import { storeyLoops } from './model-slabs.js';
import { readWalls } from './model-walls.js';
import { readOpenings } from './model-openings.js';
import { wallMap } from './model-arcs.js';
import { planFurnish, furnishProblems, KINDS, PIECES } from './furnish.js';
import { checkFit, willItFitSteps, fitProblems } from './fit-check.js';   // 0.13 MW.64
import { placeFamilies, readFamilyElements } from './family-ops.js';
import { val } from './ifc-util.js';

export function guessKind(areaM2) {
  if (areaM2 < 6) return 'bath';
  if (areaM2 < 10) return 'office';
  if (areaM2 < 20) return 'bedroom';
  return 'living';
}

export function levelRooms(ed, storey) {
  const w = new ModelWriter(ed.W, ed.api, ed.mid);
  const sid = w.byGuid(storey);   // the level's expressID (storeyLoops / readWalls take that, not the GlobalId)
  if (sid === undefined || sid === null) return [];
  return storeyLoops(w, sid).rooms.map((r, index) => ({ index, poly: r.poly, holes: r.holes || [], area: r.area, centroid: r.centroid }));
}

export function roomOpenings(ed, storey) {
  const w = new ModelWriter(ed.W, ed.api, ed.mid);
  const sid = w.byGuid(storey);
  const walls = sid === undefined || sid === null ? [] : readWalls(w, sid), byGuid = new Map(walls.map((x) => [x.guid, x]));
  const doors = [], windows = [];
  for (const o of readOpenings(w, sid, walls)) {
    const wall = byGuid.get(o.wallGuid);
    if (!wall) continue;
    const [x, y] = wallMap(wall).toW([o.offset + o.width / 2, 0]);
    if (o.kind === 'door') doors.push({ x, y, w: o.width, h: o.height, name: o.name, mark: o.mark, guid: o.guid }); else windows.push({ x, y, w: o.width, sill: o.sill });
  }
  return { doors, windows };
}

const inPoly = (poly, p) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };

export function furnishPlan(ed, { storey, room = null, at = null, kind = null, pieces = null } = {}) {
  const rooms = levelRooms(ed, storey);
  let r = null;
  if (Number.isInteger(room)) r = rooms[room];
  else if (at) r = rooms.filter((x) => inPoly(x.poly, at)).sort((a, b) => a.area - b.area)[0];
  if (!r) return { error: 'noroom', rooms: rooms.length };
  const k = KINDS.includes(kind) ? kind : guessKind(r.area / 1e6);
  const { doors, windows } = roomOpenings(ed, storey);
  const res = planFurnish(r, { kind: k, doors, windows, pieces });
  const label = 'Room ' + (r.index + 1);
  return { room: r.index, area_m2: Math.round(r.area / 1e4) / 100, kind: k, guessed: !KINDS.includes(kind), placements: res.placements, skipped: res.skipped,
    problems: furnishProblems(r, res, { id: 'room-' + r.index, label }) };
}

export function furnishOp(storey, placements) {
  return placeFamilies((placements || []).map((p) => ({ storey, family: p.family, x: p.x, y: p.y, rot: p.rot })));
}

// ======================================================================================================== 0.13 MW.64 fit check
const sizeOf = (e, k, dflt) => { const v = Number(e.instance?.[k] ?? e.values?.[k]); return v > 0 ? v : dflt; };
/** Furniture standing in a room: placed families of the furniture category (or a starter piece) whose middle is inside the room's outline.
 *  `kind` is the family key for a starter family, else generic. Width, Depth, Height are the size's values (the instance's own win). */
export function placedFurniture(ed, storey, room) {
  const w = new ModelWriter(ed.W, ed.api, ed.mid);
  const sid = w.byGuid(storey);
  if (sid === undefined || sid === null) return [];
  const out = [];
  for (const e of readFamilyElements(w)) {
    if (e.storey !== sid) continue;
    if (!PIECES[e.family] && e.category !== 'furniture') continue;
    const base = PIECES[e.family] || { w: 600, d: 600, h: 800 };
    const pw = sizeOf(e, 'Width', base.w), pd = sizeOf(e, 'Depth', base.d), ph = sizeOf(e, 'Height', base.h);
    const piece = { id: e.guid, ids: e.id, family: PIECES[e.family] ? e.family : 'generic:' + e.family, kind: PIECES[e.family] ? e.family : 'generic', name: (() => { try { return String(val(w.api.GetLine(w.mid, e.id, false)?.Name) || ''); } catch (err) { return ''; } })(), x: e.x, y: e.y, rot: e.rot, w: pw, d: pd, h: ph, label: PIECES[e.family] ? null : e.size };
    // the middle of the box decides the room: the centre of a front-origin piece is d / 2 behind its origin
    const a = (piece.rot * Math.PI) / 180, mid = PIECES[e.family] && PIECES[e.family].at !== 'free' ? [piece.x - Math.sin(a) * pd / 2, piece.y + Math.cos(a) * pd / 2] : [piece.x, piece.y];
    if (inPoly(room.poly, mid)) out.push(piece);
  }
  return out.sort((p, q) => String(p.id).localeCompare(String(q.id)));
}
const roomOf = (ed, storey, room, at) => {
  const rooms = levelRooms(ed, storey);
  return Number.isInteger(room) ? rooms[room] : at ? rooms.filter((x) => inPoly(x.poly, at)).sort((a, b) => a.area - b.area)[0] : null;
};
export function fitCheckRoom(ed, { storey, room = null, at = null, walk = 800, clearances = null } = {}) {
  const r = roomOf(ed, storey, room, at);
  if (!r) return { error: 'noroom' };
  const { doors, windows } = roomOpenings(ed, storey);
  const near = (o) => inPoly(r.poly, [o.x, o.y]) || r.poly.some((q, i) => { const b = r.poly[(i + 1) % r.poly.length]; const ab = [b[0] - q[0], b[1] - q[1]], l2 = ab[0] * ab[0] + ab[1] * ab[1] || 1, t = Math.max(0, Math.min(1, ((o.x - q[0]) * ab[0] + (o.y - q[1]) * ab[1]) / l2)); return Math.hypot(o.x - q[0] - ab[0] * t, o.y - q[1] - ab[1] * t) < 400; });
  const od = doors.filter(near), ow = windows.filter(near);
  const pieces = placedFurniture(ed, storey, r);
  const res = checkFit(r, pieces, { doors: od, windows: ow, walk, clearances });
  const names = new Map(pieces.map((p) => [p.id, p.label || null]));
  return { room: r.index, poly: r.poly, holes: r.holes || [], doors: od, windows: ow, pieces, walk, rows: res.rows, ok: res.ok, names,
    problems: fitProblems(res, { id: 'room-' + r.index, label: (row) => names.get(row.id) || String(row.id) }) };
}
/** The question as a generator (it yields before each place it measures; see fit-check.js willItFitSteps): a page runs it in slices. */
export function* fitWhatIfSteps(ed, { storey, room = null, at = null, walk = 800, clearances = null, w, d, h, family = null } = {}) {
  const r = roomOf(ed, storey, room, at);
  if (!r) return { error: 'noroom' };
  const { doors, windows } = roomOpenings(ed, storey);
  return { ...(yield* willItFitSteps(r, placedFurniture(ed, storey, r), { w, d, h, family: family || null, kind: family || null }, { doors, windows, walk, clearances })), doors };
}
export function fitWhatIf(ed, opts = {}) {
  const g = fitWhatIfSteps(ed, opts);
  for (let r = g.next(); ; r = g.next()) if (r.done) return r.value;
}

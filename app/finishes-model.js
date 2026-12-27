/* SPDX-License-Identifier: Apache-2.0 */
/**
 * finishes-model.js — room finishes in BimCraft: kept in the IFC, measured from the rooms, shown as schedules (0.10 BK.29,
 * BK.39, BK.47; session bk-r3-schedules-10). No DOM: bin/test-bimcraft.mjs --schedules runs it in Node. A thin adapter over
 * quantities/finishes.js (the one finishes model, host-free): this file reads and writes the document, turns each room into the
 * stretches of wall on its side with their doors and windows, and words the four schedules.
 *
 * Stored on IfcProject as the property set CadCraft_Finishes: Format 'cadcraft-finishes 1', Finishes (IfcText: the document as
 * JSON; rooms and walls are named by GlobalId). Each room that has a finish also gets the standard property set
 * Pset_SpaceCoveringRequirements (FloorCovering, WallCovering, CeilingCovering, SkirtingBoard and their thicknesses / height),
 * so another program reads the names without knowing our format.
 *
 *   readFinishes(w) → document (empty when the file has none) · saveFinishesOp(doc) → op (one undo step; refuses a wrong document)
 *   roomInputs(snap, loopsFor) → [{ key (GlobalId), id, number, name, storey, height, floor, ceiling, edges }…]
 *       an edge is one side of the room's outline: { wall: GlobalId | null, wallId, length, openings: [{ id, key (GlobalId), mark, offset, width, sill, height, door }] }
 *       (null wall: a room separator, or a face no straight wall was found for; it has no openings)
 *   finishData(doc, snap, loopsFor, measure) → { rooms, result: quantities/finishes.js roomFinishes }
 *   finishSchedules(doc, snap, loopsFor, { fmtLen, fmtArea, fmtVol, t, unit, measure }) → { roomfinishes, wallfinishes, zonefinishes, finishtotals, wallpaper? }
 *       wallpaper (0.13 MW.53, only when a finish is sold in rolls): strips, short pieces and rolls per room and finish, and
 *       `cutplan` { head, rows } the plan piece by piece (the host writes it as CSV)
 *       finishmaterials (0.14 MW.220, only when there is something to buy): adhesive, grout and spacers by room and finish, paint and
 *       primer in litres and cans, door casings by length and stock pieces, jamb extensions. `faces` hands in the tiled wall-face
 *       zones (finishes/wall-finishes.js): [{ room: label, name, net, materials, ids }]
 *   casingInputs(snap) → the doors and windows as quantities/casings.js takes them
 *       each a table of tables/table.js (head, cols, rows, vals, ids, cellIds, total, note, title)
 */
import { thicknessAt } from './wall-taper.js';   // FX.1069: a door or window's casing and reveal take the wall's thickness where it stands
import { ids as idsOf } from './ifc-util.js';
import { ModelWriter } from './model-write.js';
import { loopAt } from './model-rooms.js';
import { wallType, typeName } from './model-walls.js';
import { cleanFinishes, emptyFinishes, roomFinishes, finishById, sumMaterials, sumPaint, bagsOf, FINISH_FORMAT } from './quantities/finishes.js';
import { casingsOf } from './quantities/casings.js';
import { setOut } from './finishes/lib/tiles.js';
import { stripsFor, cutPlan } from './quantities/rolls.js';
import { cross2 as cross, dot2 as dot, sub2 as sub } from './geom-vec.js';   // shared helpers (0.11 PERF.74; tools/perf/util-copies.mjs)
import { lenFor, unitOfMark } from './object-units.js';   // 0.13 MU.3: units per object

export const FINISH_PSET = 'CadCraft_Finishes';
export const COVERING_PSET = 'Pset_SpaceCoveringRequirements';
const projectOf = (w) => { try { return idsOf(w.api, w.mid, 'IFCPROJECT')[0] ?? null; } catch (e) { return null; } };

export function readFinishes(w) {
  const p = w ? projectOf(w) : null;
  if (!p) return emptyFinishes();
  let ps = null;
  try { ps = w.readPset(p, FINISH_PSET); } catch (e) { ps = null; }
  if (!ps || typeof ps.Finishes !== 'string') return emptyFinishes();
  try { return cleanFinishes(JSON.parse(ps.Finishes)).doc; } catch (e) { return emptyFinishes(); }
}
/** Keep the finishes in the file. A document with a wrong entry is refused (`e.key`, `e.fill`): nothing is dropped silently. */
export function saveFinishesOp(input) {
  const r = cleanFinishes(input);
  if (r.errors.length) throw Object.assign(new Error('finishes: ' + r.errors[0].code), { key: 'fin.err.' + r.errors[0].code, fill: { at: r.errors[0].at } });
  const doc = r.doc;
  return (ed) => {
    const w = new ModelWriter(ed.W, ed.api, ed.mid);
    return w.run(() => {
      const p = projectOf(w);
      if (!p) throw Object.assign(new Error('no project'), { key: 'sched.err.noproject' });   // i18n-ignore: the person reads the key's sentence
      w.upsertPset(p, FINISH_PSET, [['Finishes', 'IFCTEXT', JSON.stringify(doc)], ['Format', 'IFCLABEL', FINISH_FORMAT + ' 1']]);
      const name = (id) => doc.finishes.find((f) => f.id === id)?.name || '', th = (id) => doc.finishes.find((f) => f.id === id)?.thickness || 0;
      const touched = [p];
      for (const [guid, set] of Object.entries(doc.rooms)) {
        const sid = w.byGuid(guid);
        if (!sid) continue;
        const rows = [];
        if (set.floor) { rows.push(['FloorCovering', 'IFCLABEL', name(set.floor)]); if (th(set.floor) > 0) rows.push(['FloorCoveringThickness', 'IFCPOSITIVELENGTHMEASURE', Math.round(w.u(th(set.floor)) * 1e6) / 1e6]); }
        if (set.walls) { rows.push(['WallCovering', 'IFCLABEL', name(set.walls)]); if (th(set.walls) > 0) rows.push(['WallCoveringThickness', 'IFCPOSITIVELENGTHMEASURE', Math.round(w.u(th(set.walls)) * 1e6) / 1e6]); }
        if (set.ceiling) { rows.push(['CeilingCovering', 'IFCLABEL', name(set.ceiling)]); if (th(set.ceiling) > 0) rows.push(['CeilingCoveringThickness', 'IFCPOSITIVELENGTHMEASURE', Math.round(w.u(th(set.ceiling)) * 1e6) / 1e6]); }
        if (set.skirting) rows.push(['SkirtingBoard', 'IFCLABEL', set.skirting.name], ['SkirtingBoardHeight', 'IFCPOSITIVELENGTHMEASURE', Math.round(w.u(set.skirting.height) * 1e6) / 1e6]);
        if (rows.length) { w.upsertPset(sid, COVERING_PSET, rows); touched.push(sid); }
      }
      return { id: p, ids: touched, made: new Map(), finishes: doc };
    });
  };
}

// ---------------------------------------------------------------------------------------------- the rooms as the model has them
/** The straight wall whose face this side of a room lies on: parallel, half its thickness away, alongside it. */
function wallOfEdge(a, b, walls) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (!(L > 1)) return null;
  const d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  let best = null;
  for (const w of walls) {
    if (w.bulge) continue;
    const wl = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
    if (!(wl > 1)) continue;
    const u = [(w.b[0] - w.a[0]) / wl, (w.b[1] - w.a[1]) / wl];
    if (Math.abs(cross(d, u)) > 0.02) continue;
    const rel = sub(m, w.a), s = dot(rel, u), off = Math.abs(cross(rel, u));
    if (s < -w.t || s > wl + w.t) continue;
    const miss = Math.abs(off - w.t / 2);
    if (miss > Math.max(3, w.t * 0.05)) continue;
    if (!best || miss < best.miss) best = { w, u, miss };
  }
  if (!best) return null;
  const sa = dot(sub(a, best.w.a), best.u), sb = dot(sub(b, best.w.a), best.u);
  return { wall: best.w, sa, sb };
}
export function roomInputs(snap, loopsFor) {
  const out = [];
  for (const sp of snap.derived?.spaces || []) {
    const L = loopsFor(sp.storey);
    const loop = L && loopAt(L.rooms, sp.seed);
    if (!loop) continue;
    const level = snap.levels.find((l) => l.id === sp.storey);
    const here = (x) => x.storey === sp.storey && loopAt(L.rooms, x.seed) === loop;
    const ceil = (snap.derived?.ceilings || []).find((c) => c.mode === 'room' && here(c)) || (snap.derived?.ceilings || []).find((c) => c.storey === sp.storey && c.mode === 'building');
    const height = ceil && ceil.height > 0 ? ceil.height : (level?.height || 0);
    const walls = (L.walls || snap.walls.filter((w) => w.storey === sp.storey));
    const edges = [];
    const ring = (poly, ringNo = 0) => {
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i], b = poly[(i + 1) % poly.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (!(len > 1)) continue;
        const hit = wallOfEdge(a, b, walls);
        if (!hit) { edges.push({ wall: null, wallId: null, length: len, openings: [], a, b, ring: ringNo }); continue; }
        const fwd = hit.sb >= hit.sa;
        const openings = snap.openings.filter((o) => o.wall === hit.wall.id).map((o) => ({ id: o.id, key: o.guid || null, mark: o.mark || o.name || '', offset: fwd ? o.offset - hit.sa : hit.sa - (o.offset + o.width), width: o.width, sill: o.kind === 'door' ? 0 : Math.max(0, o.sill || 0), height: o.height, door: o.kind === 'door' }))
          .filter((o) => o.offset < len - 1e-6 && o.offset + o.width > 1e-6);
        const last = edges[edges.length - 1];
        // two pieces of one wall in a row (the outline is split where another wall meets its far face): one stretch
        if (last && last.wallId === hit.wall.id && last._fwd === fwd && Math.abs((fwd ? last._s1 : last._s0) - hit.sa) < 1) {
          for (const o of openings) if (!last.openings.some((x) => x.id === o.id)) last.openings.push({ ...o, offset: o.offset + last.length });
          last.length += len; last.b = b; if (fwd) last._s1 = hit.sb; else last._s0 = hit.sb;
          continue;
        }
        edges.push({ wall: hit.wall.guid, wallId: hit.wall.id, wallTypeKey: hit.wall.typeKey, length: len, height: hit.wall.height, openings, a, b, ring: ringNo, _fwd: fwd, _s0: Math.min(hit.sa, hit.sb), _s1: Math.max(hit.sa, hit.sb) });
      }
    };
    ring(loop.poly);
    (loop.holes || []).forEach((h, i) => ring(h, i + 1));   // a free-standing wall or column inside the room has faces to finish too
    out.push({ key: sp.guid, id: sp.id, number: sp.number, name: sp.name, storey: sp.storey, height, hasCeiling: !!ceil, ceilingId: ceil ? ceil.id : null,
      floor: { outer: loop.poly, holes: loop.holes || [] }, ceiling: { outer: loop.poly, holes: loop.holes || [] }, edges: edges.map(({ _fwd, _s0, _s1, ...e }) => e) });
  }
  out.sort((a, b) => String(a.number).localeCompare(String(b.number), undefined, { numeric: true }));
  return out;
}
export function finishData(doc, snap, loopsFor, measure = null) {
  const rooms = roomInputs(snap, loopsFor);
  const rules = measure?.rules ? { 'finish.wall': measure.rules['finish.wall'] || null, 'finish.ceiling': measure.rules['finish.ceiling'] || null } : {};
  return { rooms, result: roomFinishes(doc, rooms, { rules, setOut }) };
}

// ---------------------------------------------------------------------------------------------- the schedules
const col = (id, kind = 'text', role = null, sum = true) => ({ id, kind, ...(role ? { role } : {}), ...(sum ? {} : { sum: false }) });
export function finishSchedules(doc, snap, loopsFor, { fmtLen, fmtArea, fmtVol, t, unit = '', measure = null, faces = [] }) {
  const { rooms, result } = finishData(doc, snap, loopsFor, measure);
  // 0.13 MU.3: a length about a room or a wall is written in its units; a total of several in theirs when they are all the same
  const lenOf = lenFor(snap.ownUnits, unitOfMark(unit), fmtLen);
  const H = (s) => (unit ? s + ' (' + unit + ')' : s);
  const levelName = (id) => snap.levels.find((l) => l.id === id)?.name || '';
  const roomOf = new Map(rooms.map((r) => [r.key, r]));
  const wallByGuid = new Map(snap.walls.map((w) => [w.guid, w]));
  const wallName = (guid) => { const w = wallByGuid.get(guid); if (!w) return t('fin.wall.other'); const ty = w.assembly || wallType(w.typeKey); return ty ? typeName(ty) : (w.typeName || ''); };
  const label = (r) => (r.number ? r.number + ' ' : '') + (r.name || '');
  const G = t('model.sch.grossarea'), D = t('model.sch.deductions'), N = t('model.sch.netarea'), TOTAL = t('model.sch.total');
  const n0 = (x, k) => (x ? (x.estimated && k === 'whole' ? '' : (x.estimated ? '≈ ' : '') + String(x[k])) : '');
  const sum = (list, f) => list.reduce((s, x) => s + (f(x) || 0), 0);
  const offcuts = result.rows.some((r) => r.tiles?.saved !== undefined);
  const note = t('fin.rule') + (result.rows.some((r) => r.tiles?.estimated) ? ' ' + t('fin.rule.estimated') : '')
    + (rooms.some((r) => doc.rooms[r.key]?.pattern) ? ' ' + t('fin.rule.pattern') : '') + (offcuts ? ' ' + t('fin.rule.offcuts') : '') + (doc.casings ? ' ' + t('fin.rule.casingskirting') : '') + (measure ? ' ' + measure.line : '');
  const idsOfRows = (list) => [...new Set(list.flatMap((r) => (r.surface === 'wall' && r.wall ? [wallByGuid.get(r.wall)?.id] : r.surface === 'ceiling' && roomOf.get(r.room)?.ceilingId ? [roomOf.get(r.room).ceilingId] : [roomOf.get(r.room)?.id])).filter((x) => x !== undefined && x !== null))];

  // ---- by room
  const byRoom = rooms.map((room) => {
    const mine = result.rows.filter((r) => r.room === room.key);
    const of = (s) => mine.filter((r) => r.surface === s);
    const names = (list) => [...new Set(list.map((r) => r.name).filter(Boolean))].join(', ');
    const sk = of('skirting')[0] || null;
    return { room, mine, floor: of('floor'), wall: of('wall'), ceiling: of('ceiling'), sk, names };
  }).filter((x) => x.mine.length);
  const roomfinishes = {
    title: t('fin.sch.rooms'),
    head: [t('model.room.number'), t('model.room.longname'), t('model.level'), t('fin.h.floor'), t('fin.h.floorarea'), t('fin.h.walls'), t('fin.h.wallarea'), t('fin.h.ceiling'), t('fin.h.ceilingarea'), t('fin.h.skirting'), H(t('fin.h.skirtinglength'))],
    cols: [col('number'), col('room', 'text', 'room'), col('level', 'text', 'level'), col('floor', 'text', 'type'), col('floorarea', 'area'), col('walls'), col('wallarea', 'area'), col('ceiling'), col('ceilingarea', 'area'), col('skirting'), col('skirtinglength', 'length')],
    rows: byRoom.map((x) => [x.room.number, x.room.name, levelName(x.room.storey), x.names(x.floor), x.floor.length ? fmtArea(sum(x.floor, (r) => r.net)) : '', x.names(x.wall), x.wall.length ? fmtArea(sum(x.wall, (r) => r.net)) : '',
      x.names(x.ceiling), x.ceiling.length ? fmtArea(sum(x.ceiling, (r) => r.net)) : '', x.sk ? x.sk.name : '', x.sk ? lenOf([x.room.id])(x.sk.net) : '']),
    vals: byRoom.map((x) => [null, null, null, null, x.floor.length ? sum(x.floor, (r) => r.net) : null, null, x.wall.length ? sum(x.wall, (r) => r.net) : null, null, x.ceiling.length ? sum(x.ceiling, (r) => r.net) : null, null, x.sk ? x.sk.net : null]),
    ids: byRoom.map((x) => [x.room.id]),
    cellIds: byRoom.map((x) => [null, null, null, null, null, null, idsOfRows(x.wall), null, x.ceiling.length ? idsOfRows(x.ceiling) : null, null, x.sk ? idsOfRows(x.wall.length ? x.wall : []).concat(x.sk.openings).filter((v, i, a) => a.indexOf(v) === i) : null].map((c) => (c && c.length ? c : null))),
    note,
  };
  roomfinishes.total = [TOTAL, '', '', '', fmtArea(sum(byRoom, (x) => sum(x.floor, (r) => r.net))), '', fmtArea(sum(byRoom, (x) => sum(x.wall, (r) => r.net))), '', fmtArea(sum(byRoom, (x) => sum(x.ceiling, (r) => r.net))), '', lenOf(byRoom.map((x) => x.room.id))(sum(byRoom, (x) => (x.sk ? x.sk.net : 0)))];
  roomfinishes.cols[2].order = snap.levels.map((l) => l.name);

  // ---- by wall: every stretch of wall and the band of it a finish covers
  const wr = result.rows.filter((r) => r.surface === 'wall');
  const wallfinishes = {
    title: t('fin.sch.walls'),
    head: [t('model.room.longname'), t('model.sch.wall'), t('qty.sch.finish'), t('fin.h.zone'), H(t('fin.h.from')), H(t('fin.h.to')), H(t('model.prop.length')), G, D, N, t('fin.h.whole'), t('fin.h.cut'), t('fin.h.order')],
    cols: [col('room', 'text', 'room'), col('wall'), col('finish', 'text', 'type'), col('zone'), col('from', 'length', null, false), col('to', 'length', null, false), col('length', 'length'), col('gross', 'area'), col('deductions', 'area'), col('net', 'area'), col('whole', 'count'), col('cut', 'count'), col('order', 'count')],
    rows: wr.map((r) => [label(roomOf.get(r.room)), r.wall ? wallName(r.wall) : t('fin.wall.other'), r.name, r.zoneName || '', ...[r.from, r.to, r.length].map(lenOf(idsOfRows([r]))), fmtArea(r.gross), fmtArea(r.deductions), fmtArea(r.net), n0(r.tiles, 'whole'), n0(r.tiles, 'cut'), n0(r.tiles, 'order')]),
    vals: wr.map((r) => [null, null, null, null, r.from, r.to, r.length, r.gross, r.deductions, r.net, r.tiles && !r.tiles.estimated ? r.tiles.whole : null, r.tiles ? r.tiles.cut : null, r.tiles ? r.tiles.order : null]),
    ids: wr.map((r) => idsOfRows([r])),
    cellIds: wr.map((r) => [null, null, null, null, null, null, null, null, r.openings.length ? r.openings : null, null, null, null, null]),
    total: [TOTAL, '', '', '', '', '', lenOf(idsOfRows(wr))(sum(wr, (r) => r.length)), fmtArea(sum(wr, (r) => r.gross)), fmtArea(sum(wr, (r) => r.deductions)), fmtArea(sum(wr, (r) => r.net)), '', '', ''],
    note,
  };

  // ---- by zone
  const zs = doc.zones.map((z) => ({ z, rows: result.rows.filter((r) => r.zone === z.id) })).filter((x) => x.rows.length);
  const tl = (list) => { const tt = list.map((r) => r.tiles).filter(Boolean); return tt.length ? { whole: sum(tt, (x) => x.whole), cut: sum(tt, (x) => x.cut), order: sum(tt, (x) => x.order), estimated: tt.some((x) => x.estimated) } : null; };
  const zonefinishes = {
    title: t('fin.sch.zones'),
    head: [t('fin.h.zone'), t('model.room.longname'), t('fin.h.surface'), t('qty.sch.finish'), N, t('fin.h.whole'), t('fin.h.cut'), t('fin.h.order'), t('fin.h.substrate'), t('fin.h.substratevol')],
    cols: [col('zone'), col('room', 'text', 'room'), col('surface'), col('finish', 'text', 'type'), col('net', 'area'), col('whole', 'count'), col('cut', 'count'), col('order', 'count'), col('substrate'), col('substratevolume', 'volume')],
    rows: zs.map(({ z, rows }) => { const x = tl(rows); return [z.name, label(roomOf.get(z.room)), t('fin.surface.' + z.surface), rows[0].name, fmtArea(sum(rows, (r) => r.net)), n0(x, 'whole'), n0(x, 'cut'), n0(x, 'order'), rows[0].substrate?.name || '', rows[0].substrate ? fmtVol(sum(rows, (r) => r.substrate?.volume)) : '']; }),
    vals: zs.map(({ rows }) => { const x = tl(rows); return [null, null, null, null, sum(rows, (r) => r.net), x && !x.estimated ? x.whole : null, x ? x.cut : null, x ? x.order : null, null, rows[0].substrate ? sum(rows, (r) => r.substrate?.volume) : null]; }),
    ids: zs.map(({ rows }) => idsOfRows(rows)),
    total: [TOTAL, '', '', '', fmtArea(sum(zs, (x) => sum(x.rows, (r) => r.net))), '', '', '', '', ''],
    note,
  };

  // ---- quantities by finish: what to order
  const tot = result.totals;
  const finishtotals = {
    title: t('fin.sch.totals'),
    head: [t('qty.sch.finish'), t('fin.h.kind'), N, t('fin.h.whole'), t('fin.h.cut'), t('fin.h.order'), t('fin.h.substrate'), t('fin.h.substratevol'), t('fin.h.volume')],
    cols: [col('finish', 'text', 'type'), col('kind'), col('net', 'area'), col('whole', 'count'), col('cut', 'count'), col('order', 'count'), col('substrate'), col('substratevolume', 'volume'), col('volume', 'volume')],
    rows: tot.map((g) => [g.name, t('fin.kind.' + g.kind), fmtArea(g.net), n0(g.tiles, 'whole'), n0(g.tiles, 'cut'), n0(g.tiles, 'order'), g.substrate?.name || '', g.substrate ? fmtVol(g.substrate.volume) : '', g.volume > 0 ? fmtVol(g.volume) : '']),
    vals: tot.map((g) => [null, null, g.net, g.tiles && !g.tiles.estimated ? g.tiles.whole : null, g.tiles ? g.tiles.cut : null, g.tiles ? g.tiles.order : null, null, g.substrate ? g.substrate.volume : null, g.volume > 0 ? g.volume : null]),
    ids: tot.map((g) => idsOfRows(result.rows.filter((r) => r.finish?.id === g.finish))),
    total: [TOTAL, '', fmtArea(sum(tot, (g) => g.net)), '', '', '', '', tot.some((g) => g.substrate) ? fmtVol(sum(tot, (g) => g.substrate?.volume)) : '', ''],
    note,
  };
  if (offcuts) {   // one more column at the end, only when a finish uses its offcuts
    finishtotals.head.push(t('fin.h.saved')); finishtotals.cols.push(col('saved', 'count')); finishtotals.total.push('');
    tot.forEach((g, i) => { finishtotals.rows[i].push(g.tiles?.saved !== undefined ? String(g.tiles.saved) : ''); finishtotals.vals[i].push(g.tiles?.saved ?? null); });
  }
  const wallpaper = wallpaperSchedule(doc, rooms, { fmtLen, lenOf, idsOfRows, t, H, note, label, TOTAL, roomOf, wallName });
  const finishmaterials = materialSchedule(doc, snap, rooms, result, { fmtLen, lenOf, fmtArea, fmtVol, t, H, label, TOTAL, roomOf, faces, idsOfRows });
  return { roomfinishes, wallfinishes, zonefinishes, finishtotals, ...(wallpaper ? { wallpaper } : {}), ...(finishmaterials ? { finishmaterials } : {}), data: { rooms, result } };
}

// ---------------------------------------------------------------------------------------------- finishing materials (0.14 MW.220)
/** The doors and windows with what casings need: the wall's thickness and whether it is an outer wall; a Library frame's own depth. */
export function casingInputs(snap) {
  const walls = new Map(snap.walls.map((w) => [w.id, w]));
  return (snap.openings || []).map((o) => {
    const w = walls.get(o.wall), f = o.library?.frame;
    if (!w) return null;
    const own = f && f.depth > 0 ? ((f.stretch || []).includes('y') ? thicknessAt(w, o.offset + o.width / 2) : f.depth) : null;   // a frame that stretches to its wall needs no extension
    return { id: o.id, kind: o.kind, mark: o.mark || o.name || '', storey: o.storey, width: o.width, height: o.height, wall: thicknessAt(w, o.offset + o.width / 2), exterior: !!(w.assembly || wallType(w.typeKey))?.exterior, ...(own ? { frame: own } : {}) };
  }).filter(Boolean);
}
const round2 = (x) => (Math.round(x * 100) / 100).toFixed(2);
function materialSchedule(doc, snap, rooms, result, { fmtLen, lenOf, fmtArea, fmtVol, t, H, label, TOTAL, roomOf, faces, idsOfRows }) {
  const col = (id, kind = 'text', role = null) => ({ id, kind, ...(role ? { role } : {}), sum: false });
  const rows = [], vals = [], ids = [];
  let estimated = false, noThickness = false;
  const line = (item, where, finish, v, els) => {
    const { area = null, length = null, litres = null, kg = null, count = null, buy = '' } = v;
    rows.push([t('fin.mat.' + item), where, finish, area === null ? '' : fmtArea(area), length === null ? '' : lenOf(els)(length), litres === null ? '' : round2(litres), kg === null ? '' : round2(kg), count === null ? '' : String(count), buy]);
    vals.push([null, null, null, area, length, litres, kg, count, null]);
    ids.push(els);
  };
  const cans = (list) => list.map((c) => c.n + ' × ' + c.size + ' L').join(' + ');   // i18n-ignore: L is the litre's symbol
  const bagLines = (where, name, finish, list, els) => {
    const sub = finish?.substrate;
    if (!(sub?.bagYield > 0)) return;
    const vol = list.reduce((s, r) => s + (r.substrate?.volume || 0), 0);
    if (!(vol > 0)) return;
    line('bags', where, sub.name, { litres: vol / 1e6, count: bagsOf(vol, sub), buy: fmtVol(vol) }, els);
  };
  const packs = (m) => t('fin.mat.packs', { n: m.packs, size: m.pack });
  const tileLines = (where, name, net, m, els, total) => {
    estimated = estimated || m.estimated;
    if (m.grout === null) noThickness = true;
    line('adhesive', where, name, { area: net, kg: m.adhesive }, els);
    line('grout', where, name, { area: net, litres: m.grout === null ? null : m.grout / 1e6, kg: m.groutKg }, els);
    line('spacers', where, name, { count: m.spacers, buy: total ? packs(m) : '' }, els);
  };
  const paintLines = (where, name, p, els) => {
    line('paint', where, name, { area: p.area, litres: p.litres, buy: cans(p.cans) }, els);
    if (p.primer > 0) line('primer', where, name, { area: p.area, litres: p.primer, buy: cans(p.primerCans) }, els);
  };
  // ---- by finish, room by room, then the finish's total
  const done = result.totals.filter((g) => g.materials || g.paint || finishById(doc, g.finish)?.substrate?.bagYield > 0);
  for (const g of done) {
    const finish = finishById(doc, g.finish), mine = result.rows.filter((r) => r.finish?.id === g.finish);
    for (const room of rooms) {
      const here = mine.filter((r) => r.room === room.key);
      if (!here.length) continue;
      const els = idsOfRows(here), net = here.reduce((s, r) => s + r.net, 0), m = sumMaterials(here), p = sumPaint(here, finish);
      if (m) tileLines(label(room), g.name, net, m, els, true);
      if (p) paintLines(label(room), g.name, p, els);
      bagLines(label(room), g.name, finish, here, els);
    }
    if (new Set(mine.map((r) => r.room)).size > 1) {
      const els = idsOfRows(mine), where = t('fin.mat.total');
      if (g.materials) tileLines(where, g.name, g.net, g.materials, els, true);
      if (g.paint) paintLines(where, g.name, g.paint, els);
      bagLines(where, g.name, finish, mine, els);
    }
  }
  // ---- skirting pieces and wet rooms, room by room (only where the person asked for them: an older file gets no new line)
  for (const room of rooms) {
    const here = result.rows.filter((r) => r.room === room.key), els = idsOfRows(here);
    const sk = here.find((r) => r.surface === 'skirting' && r.pieces);
    if (sk) {
      const p = sk.pieces, stock = doc.rooms[room.key]?.skirting?.stock;
      line('skirtinside', label(room), sk.name, { count: p.inside }, els);
      line('skirtoutside', label(room), sk.name, { count: p.outside }, els);
      line('skirtcaps', label(room), sk.name, { count: p.caps }, els);
      if (p.joiners !== null) line('skirtjoiners', label(room), sk.name, { count: p.joiners, buy: t('fin.mat.lengths', { n: p.lengths, size: fmtLen(stock) }) }, els);
    }
    const wet = here.find((r) => r.surface === 'waterproofing');
    if (wet) {
      const w = wet.wet;
      line('waterproof', label(room), t('fin.mat.wetof', { height: lenOf([room.id])(w.height) }), { area: w.area, litres: w.litres, buy: w.litres === null ? '' : t('fin.mat.coats', { n: w.coats }) }, els);
      line('waterband', label(room), w.bandWidth ? t('fin.mat.bandof', { width: lenOf([room.id])(w.bandWidth) }) : '', { length: w.bandLength }, els);
    }
  }
  // ---- tiled zones drawn on wall faces
  const byFace = new Map();
  for (const f of faces || []) {
    const k = f.room + '\u0000' + f.name;
    if (!byFace.has(k)) byFace.set(k, { room: f.room, name: f.name, net: 0, list: [], ids: new Set() });
    const g = byFace.get(k); g.net += f.net; g.list.push(f); for (const i of f.ids) g.ids.add(i);
  }
  for (const g of byFace.values()) { const m = sumMaterials(g.list); if (m) tileLines(g.room, t('fin.mat.onfaces', { name: g.name }), g.net, m, [...g.ids], true); }
  // ---- casings and jamb extensions
  if (doc.casings) {
    const inputs = casingInputs(snap), by = new Map(inputs.map((o) => [o.id, o])), c = casingsOf(inputs, doc.casings);
    const level = (id) => snap.levels.find((l) => l.id === id)?.name || '';
    const who = (o) => [o.mark || t('fin.mat.' + o.kind), level(o.storey)].filter(Boolean).join(', ');
    const kind = t('fin.mat.casingof', { width: fmtLen(doc.casings.width) });
    for (const r of c.rows) {
      const o = by.get(r.id);
      line('casing', who(o), kind, { length: r.length, count: null, buy: t(r.sides === 2 ? 'fin.mat.sides2' : 'fin.mat.sides1') }, [r.id]);
      if (r.jamb) line('jamb', who(o), t('fin.mat.jambof', { width: lenOf([r.id])(r.jamb.width) }), { length: r.jamb.length }, [r.id]);
    }
    if (c.rows.length) {
      line('casing', t('fin.mat.total'), kind, { length: c.length, count: c.pieces, buy: t('fin.mat.lengths', { n: c.pieces, size: fmtLen(doc.casings.stock) }) }, c.rows.map((r) => r.id));
      if (c.jambLength) line('jamb', t('fin.mat.total'), '', { length: c.jambLength }, c.rows.filter((r) => r.jamb).map((r) => r.id));
    }
  }
  if (!rows.length) return null;
  return {
    title: t('fin.sch.materials'),
    head: [t('fin.mat.h.item'), t('fin.mat.h.where'), t('qty.sch.finish'), t('model.sch.netarea'), H(t('model.prop.length')), t('fin.mat.h.litres'), t('fin.mat.h.kg'), t('fin.mat.h.count'), t('fin.mat.h.buy')],
    cols: [col('item', 'text', 'type'), col('where'), col('finish'), col('net', 'area'), col('length', 'length'), col('liters', 'number'), col('kg', 'number'), col('count', 'number'), col('buy')],
    rows, vals, ids,
    total: [TOTAL, '', '', '', '', '', '', '', ''],
    note: t('fin.mat.rule') + (estimated ? ' ' + t('fin.mat.rule.estimated') : '') + (noThickness ? ' ' + t('fin.mat.rule.nothickness') : '') + (doc.casings ? ' ' + t('fin.mat.rule.casings') : '')
      + (result.rows.some((r) => r.pieces) ? ' ' + t('fin.mat.rule.pieces') : '') + (result.rows.some((r) => r.substrate?.bags !== undefined) ? ' ' + t('fin.mat.rule.bags') : '') + (result.rows.some((r) => r.surface === 'waterproofing') ? ' ' + t('fin.mat.rule.wet') : ''),
  };
}

// ---------------------------------------------------------------------------------------------- wallpaper in rolls (0.13 MW.53)
/** The fifth finish schedule: per room and finish its strips, short pieces and rolls; per finish the waste. null when no finish has rolls. */
function wallpaperSchedule(doc, rooms, { fmtLen, lenOf, idsOfRows, t, H, note, label, TOTAL, roomOf, wallName }) {
  const papers = doc.finishes.filter((f) => f.kind === 'sheet' && f.rolls);
  const rows = [], vals = [], ids = [], plan = [], errors = [];
  const pct = (x) => (Math.round(x * 10) / 10).toFixed(1) + ' %';
  for (const f of papers) {
    const mine = [];
    for (const room of rooms) {
      const set = doc.rooms[room.key];
      if (!set || set.walls !== f.id) continue;
      const zones = doc.zones.filter((z) => z.room === room.key && z.surface === 'wall');
      const r = stripsFor(room, f, { startEdge: set.start || 0, zones });
      if (r.strips.length) mine.push({ room, r });
    }
    if (!mine.length) continue;
    const all = mine.flatMap((x) => x.r.strips);
    const cp = cutPlan(all, f.rolls);
    if (!cp.ok) { errors.push(t('fin.wp.err.roll_short', { finish: f.name, need: fmtLen(cp.error.need), have: fmtLen(cp.error.have) })); }
    for (const { room, r } of mine) {
      const touched = cp.ok ? cp.rolls.filter((k) => k.pieces.some((p) => p.room === room.key)).length : null;
      const used = r.strips.reduce((a, s) => a + s.length, 0);
      rows.push([f.name, label(room), String(r.columns), String(r.short), lenOf([room.id])(used), touched === null ? '' : String(touched), '', '']);
      vals.push([null, null, r.columns, r.short, used, touched, null, null]);
      ids.push([room.id]);
    }
    const used = all.reduce((a, s) => a + s.length, 0), F = lenOf(mine.map((x) => x.room.id));
    rows.push([f.name, t('fin.wp.total'), String(mine.reduce((a, x) => a + x.r.columns, 0)), String(all.filter((s) => s.kind !== 'full').length), F(used), cp.ok ? String(cp.count) : '', cp.ok ? F(cp.waste) : '', cp.ok ? pct(cp.wastePct) : '']);
    vals.push([null, null, null, null, null, null, null, null]);   // a total line: no number of it is added to the others
    ids.push(mine.map((x) => x.room.id));
    if (cp.ok) for (const k of cp.rolls) for (const p of k.pieces) { const G = lenOf(idsOfRows([{ surface: 'wall', wall: p.wall, room: p.room }])); plan.push([f.name, String(k.n), p.label, label(roomOf.get(p.room)), p.wall ? wallName(p.wall) : '', G(p.length), G(p.at)]); }
  }
  if (!rows.length) return null;
  const col = (id, kind = 'text', role = null) => ({ id, kind, ...(role ? { role } : {}) });
  return {
    title: t('fin.sch.wallpaper'),
    head: [t('qty.sch.finish'), t('model.room.longname'), t('fin.wp.h.strips'), t('fin.wp.h.short'), H(t('fin.wp.h.length')), t('fin.wp.h.rolls'), H(t('fin.wp.h.waste')), t('fin.wp.h.wastepct')],
    cols: [col('finish', 'text', 'type'), col('room', 'text', 'room'), col('strips', 'count'), col('short', 'count'), col('length', 'length'), col('rolls', 'count'), col('waste', 'length'), col('wastepct')],
    rows, vals, ids,
    total: [TOTAL, '', '', '', '', '', '', ''],
    note: t('fin.wp.rule') + (errors.length ? ' ' + errors.join(' ') : '') + ' ' + note,
    cutplan: { head: [t('qty.sch.finish'), t('fin.wp.c.roll'), t('fin.wp.c.piece'), t('model.room.longname'), t('model.sch.wall'), H(t('fin.wp.h.length')), H(t('fin.wp.c.start'))], rows: plan },
  };
}

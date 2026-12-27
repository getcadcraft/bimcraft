/* SPDX-License-Identifier: Apache-2.0 */
/**
 * model-modify.js — Move (with Copy), Align and Distribute for the elements BimCraft draws (0.8 D8.3, session bim-08). No DOM:
 * bin/test-bimcraft.mjs --modify runs it in Node. Plan mm, in the elements' own storey axes. The names (MOVE, ALIGN, DISTRIBUTE)
 * and the options are CadCraft's (cadcraft/dev/align.js): side left | center | right | top | middle | bottom, to selection | first |
 * last | point, axis h | v, mode centers | gaps.
 *
 *   movables(w, storey?) → [{ kind: 'wall'|'floor'|'column'|'item', guid, storey, box: { minX, minY, maxX, maxY } }]
 *   alignMoves(list, { side, to, point }) → Map(guid → [dx, dy])     list = movables in pick order (first / last = the ends)
 *   distributeMoves(list, { axis, mode })  → Map(guid → [dx, dy])    first and last along the axis stay; fewer than 3 → empty
 *   moveElements(moves, { copy })  moves = [{ guid, dx, dy }] → op (ONE undo step, travels in Studio Live like every model change)
 *
 * What moves with what: a wall takes its doors and windows (they sit in the wall's own frame) and the rooms, floors and ceilings that
 * follow the walls are brought up to date; a drawn floor takes its openings; a column and a placed library item move by their
 * insertion point. Doors and windows alone are not moved here (they slide along their wall: model-openings.js). Copy makes new
 * walls (with their doors and windows), floors, columns, and (0.12.2 FX.716, model-xform.js) stairs, ramps, railings, roof planes, devices
 * not on walls, paving and placed library items; a picture is not copied. A pinned element does not move (pin.js).
 */
import { ModelWriter } from './model-write.js';
import { readWalls, updateWall, addWall } from './model-walls.js';
import { moveJoined } from './wall-square.js';
import { readOpenings, addOpening } from './model-openings.js';
import { readColumns, copyColumn } from './model-columns.js';
import { readBeams, beamArcPoints, remakeBeam } from './model-beams.js';   // MW.419: beams (straight or curved) move, copy, turn and mirror
import { readDrawnFloors, shiftDrawnFloor, writeDrawnFloor } from './model-floors.js';
import { placedItems, moveItemsIn } from './model-move.js';
import { readStairs, moveStairIn } from './res-stair.js';
import { readRamps, moveRampIn } from './model-ramps.js';
import { readRailings, moveRailingIn } from './res-railing.js';
import { readRoofPlanes, moveRoofPlaneIn } from './res-roofplane.js';
import { readDevices, moveDeviceIn } from './res-elec.js';
import { readHardscape, moveHardscapeIn } from './res-terrain.js';
import { readTrees, moveTreeIn } from './planting-model.js';   // 0.14 MW.368: a tree moved by hand is pinned
import { readPictures, movePictureIn } from './model-picture.js';
import { readRuns } from './mep-model.js';   // FX.1082: pipe and duct runs and equipment move with the Move tool too
import { readEquipment, moveEquipmentIn } from './mep/equipment.js';
import { op, settleFor, afterWallMove } from './model-ops.js';
import { wholeStackGuids, carryStacks } from './wall-stack-model.js';   // MW.823: a stacked wall moves and copies as one
import { holdPlan } from './wall-tools.js';   // 0.9 WT.3 / WT.7: walls locked to others or to grid lines
import { val } from './ifc-util.js';
import { carryObjectUnits } from './object-units.js';   // 0.13 MU.3: units per object
import { pinGuard } from './pin-core.js';
import { copyKindIn, kindWord } from './model-xform.js';
import { translation } from './xform.js';
import { moveLinesIn } from './line-elements.js';   // MW.271: Align takes beams, runs and the other line elements too
import { raiseIn } from './model-raise.js';   // MW.819: up and down (a move's dz)

const fail = (key) => { throw Object.assign(new Error(key), { key }); };
const boxOfPts = (pts) => ({ minX: Math.min(...pts.map((p) => p[0])), minY: Math.min(...pts.map((p) => p[1])), maxX: Math.max(...pts.map((p) => p[0])), maxY: Math.max(...pts.map((p) => p[1])) });

/** The walls' outline (centre line ± half the thickness at each end), floors' points, columns' corners, items' insertion point. */
export function movables(w, storey = null) {
  const out = [];
  for (const x of readWalls(w, storey)) {
    const L = Math.hypot(x.b[0] - x.a[0], x.b[1] - x.a[1]) || 1, n = [-(x.b[1] - x.a[1]) / L * x.t / 2, (x.b[0] - x.a[0]) / L * x.t / 2];
    out.push({ kind: 'wall', guid: x.guid, storey: x.storey, box: boxOfPts([[x.a[0] + n[0], x.a[1] + n[1]], [x.a[0] - n[0], x.a[1] - n[1]], [x.b[0] + n[0], x.b[1] + n[1]], [x.b[0] - n[0], x.b[1] - n[1]]]) });
  }
  for (const f of readDrawnFloors(w, storey)) out.push({ kind: 'floor', guid: f.guid, storey: f.storey, box: boxOfPts(f.points) });
  for (const c of readColumns(w, storey)) {
    const a = (c.angle || 0) * Math.PI / 180, hw = c.width / 2, hd = (c.shape === 'round' ? c.width : c.depth) / 2;
    const pts = c.shape === 'round' ? [[c.at[0] - hw, c.at[1] - hw], [c.at[0] + hw, c.at[1] + hw]]
      : [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([x, y]) => [c.at[0] + x * Math.cos(a) - y * Math.sin(a), c.at[1] + x * Math.sin(a) + y * Math.cos(a)]);
    out.push({ kind: 'column', guid: c.guid, storey: c.storey, box: boxOfPts(pts) });
  }
  for (const b of readBeams(w, storey)) {   // MW.419: the beam's centre line (the arc's points when curved) ± half its width
    const h = (b.width || 0) / 2, P = b.bulge ? beamArcPoints(b.a, b.b, b.bulge) : [b.a, b.b], bx = boxOfPts(P);
    out.push({ kind: 'beam', guid: b.guid, storey: b.storey, box: { minX: bx.minX - h, minY: bx.minY - h, maxX: bx.maxX + h, maxY: bx.maxY + h } });
  }
  for (const st of readStairs(w)) {
    if (storey !== null && st.storey !== storey) continue;
    out.push({ kind: 'stair', guid: st.guid, storey: st.storey, ids: [st.id, ...st.parts], box: { minX: st.start[0], minY: st.start[1], maxX: st.start[0], maxY: st.start[1] } });
  }
  // placed by a spec (a start point, a path or an outline): moved by changing the spec and making the shape again
  const spec = (kind, list, pts) => { for (const x of list) { if (storey !== null && x.storey !== storey) continue; const P = pts(x); if (P.length) out.push({ kind, guid: x.guid, storey: x.storey, ...(x.parts ? { ids: [x.id, ...x.parts] } : x.id != null ? { ids: [x.id] } : {}),   /* FX.1082: a click in the plan picks the element by its own id; byGuid does not know devices, so the id is listed here */ box: boxOfPts(P) }); } };
  spec('ramp', readRamps(w), (r) => [r.start]);
  spec('railing', readRailings(w), (r) => r.points);
  spec('roofplane', readRoofPlanes(w), (r) => r.points);
  spec('device', readDevices(w), (d) => [d.at]);   // FX.1082: a device on a wall moves too (it lands on the nearest wall face, res-elec.js moveDeviceIn); it also follows its wall when that moves
  for (const r of readRuns(w)) {   // FX.1082: a pipe or duct run (its parts are what a click in the plan picks); runs fixed to equipment refuse in moveLinesIn
    if (storey !== null && r.storey !== storey) continue;
    out.push({ kind: 'run', runKind: r.kind, guid: r.guid, storey: r.storey, ids: [r.id, ...(r.parts || [])], box: boxOfPts(r.points) });
  }
  spec('equipment', readEquipment(w), (e) => [[e.x, e.y]]);   // FX.1082
  spec('hardscape', readHardscape(w), (h) => h.points);
  spec('tree', readTrees(w), (x) => [[x.x, x.y]]);
  spec('picture', readPictures(w), (p) => (p.plane === 'vertical' ? [p.a, p.b] : [[p.x, p.y]]));
  for (const it of placedItems(w, storey)) out.push({ kind: 'item', guid: it.guid, storey: it.storey, ids: [it.id], box:   /* MW.447: found by its own id (byGuid does not know every furnishing class) */  { minX: it.x, minY: it.y, maxX: it.x, maxY: it.y } });
  return out;
}

const SPEC_MOVERS = { ramp: moveRampIn, railing: moveRailingIn, roofplane: moveRoofPlaneIn, device: moveDeviceIn, equipment: moveEquipmentIn, hardscape: moveHardscapeIn, tree: moveTreeIn, picture: movePictureIn };
const SIDES = { left: ['x', 'minX'], center: ['x', 'mid'], right: ['x', 'maxX'], top: ['y', 'maxY'], middle: ['y', 'mid'], bottom: ['y', 'minY'] };
const at = (b, ax, k) => (k === 'mid' ? (ax === 'x' ? (b.minX + b.maxX) / 2 : (b.minY + b.maxY) / 2) : b[k]);

export function alignMoves(list, { side = 'left', to = 'selection', point = null } = {}) {
  const out = new Map();
  if (!list.length || !SIDES[side]) return out;
  const [ax, k] = SIDES[side];
  let target;
  if (to === 'point') { if (!point) return out; target = ax === 'x' ? point[0] : point[1]; }
  else if (to === 'first' || to === 'last') target = at((to === 'first' ? list[0] : list[list.length - 1]).box, ax, k);
  else {
    const all = { minX: Math.min(...list.map((e) => e.box.minX)), minY: Math.min(...list.map((e) => e.box.minY)), maxX: Math.max(...list.map((e) => e.box.maxX)), maxY: Math.max(...list.map((e) => e.box.maxY)) };
    target = at(all, ax, k);
  }
  for (const e of list) { const d = target - at(e.box, ax, k); if (Math.abs(d) > 1e-9) out.set(e.guid, ax === 'x' ? [d, 0] : [0, d]); }
  return out;
}

export function distributeMoves(list, { axis = 'h', mode = 'gaps' } = {}) {
  const out = new Map();
  if (list.length < 3) return out;
  const lo = axis === 'h' ? 'minX' : 'minY', hi = axis === 'h' ? 'maxX' : 'maxY';
  const row = list.slice().sort((a, b) => (a.box[lo] + a.box[hi]) - (b.box[lo] + b.box[hi]));
  const first = row[0], last = row[row.length - 1], n = row.length;
  if (mode === 'centers') {
    const c0 = (first.box[lo] + first.box[hi]) / 2, c1 = (last.box[lo] + last.box[hi]) / 2;
    row.forEach((e, i) => { const d = c0 + (c1 - c0) * i / (n - 1) - (e.box[lo] + e.box[hi]) / 2; if (Math.abs(d) > 1e-9) out.set(e.guid, axis === 'h' ? [d, 0] : [0, d]); });
  } else {
    const span = last.box[hi] - first.box[lo], sizes = row.reduce((s, e) => s + (e.box[hi] - e.box[lo]), 0), gap = (span - sizes) / (n - 1);
    let edge = first.box[lo];
    for (const e of row) { const d = edge - e.box[lo]; if (Math.abs(d) > 1e-9) out.set(e.guid, axis === 'h' ? [d, 0] : [0, d]); edge += (e.box[hi] - e.box[lo]) + gap; }
  }
  return out;
}

/** Move (or copy) the elements by their own (dx, dy) and, for the kinds with a height of their own, dz (MW.819). One change; walls moved or made are settled once at the end. */
export function moveElements(moves, { copy = false } = {}) {
  const list = moves.map((m) => ({ guid: m.guid, dx: Number(m.dx) || 0, dy: Number(m.dy) || 0, dz: Number(m.dz) || 0, ...(m.el ? { el: m.el } : {}) }));
  const gids = new Map();   // copies: source GlobalId → the copy's, fixed on the first run so Redo makes the same ones
  return op((w) => {
    const kinds = new Map(movables(w).map((e) => [e.guid, e]));
    const walls = readWalls(w), ops0 = copy ? readOpenings(w, null, walls) : [];
    const cols = readColumns(w), floors = readDrawnFloors(w);
    const storeys = new Set(), made = new Map(), items = [], wallMoves = new Map();
    const gid = (g) => { if (!gids.has(g)) gids.set(g, val(w.guid())); return gids.get(g); };
    const lines = [], raises = [];
    const all = wholeStackGuids(walls, list.map((m) => m.guid)).map((g) => list.find((m) => m.guid === g) || { ...list.find((m) => walls.find((x) => x.guid === m.guid)?.stack?.id === walls.find((x) => x.guid === g).stack.id), guid: g });   // MW.823
    const copied = new Map();
    for (const m of all) {
      if (m.el && !copy) { if (Math.abs(m.dx) + Math.abs(m.dy) > 0) lines.push(m); continue; }   // MW.271: moved together below
      const e = kinds.get(m.guid);
      if (!e) fail('model.move.err.kind');
      const plan = Math.abs(m.dx) + Math.abs(m.dy) > 0;
      if (!plan && !m.dz) continue;
      if (!copy) pinGuard(w, w.productByGuid(m.guid));   // 0.12.2 FX.716: a pinned element does not move (pin.js)
      storeys.add(e.storey);
      if (m.dz) raises.push({ kind: e.kind, guid: m.guid, dz: m.dz });
      if (!plan && !copy) continue;   // MW.819: straight up or down: nothing moves on the plan
      if (e.kind === 'run' && !copy) { lines.push({ ...m, el: { kind: e.runKind, guid: m.guid, storey: e.storey } }); continue; }   // FX.1082: moved with moveLinesIn below
      if (e.kind === 'wall') {
        const x = walls.find((y) => y.guid === m.guid), a = [x.a[0] + m.dx, x.a[1] + m.dy], b = [x.b[0] + m.dx, x.b[1] + m.dy];
        if (!copy) { wallMoves.set(m.guid, [m.dx, m.dy]); continue; }   // 0.9 FX.62: moved together below, so the walls joined to them follow
        const r = addWall(w, { storey: x.storey, a, b, typeKey: x.typeKey, baseOffset: x.baseOffset, topLevel: x.topLevel, topOffset: x.topOffset, height: x.fixedHeight, extSide: x.extSide, bulge: x.bulge, justification: x.justification, guid: gid(m.guid), ...(x.ts ? { taper: { ts: x.ts, te: x.te, fix: x.fix } } : {}) });
        made.set(r.guid, r.id); copied.set(m.guid, r.guid);
        for (const o of ops0.filter((q) => q.wallGuid === m.guid)) {
          addOpening(w, { wall: r.guid, typeKey: o.typeKey, family: o.family, values: o.values, instance: o.instance, sizeName: o.sizeName, offset: o.offset, width: o.width, height: o.height, sill: o.sill, hand: o.hand, face: o.face, detail: o.detail, guid: gid(o.guid), openingGuid: gid(o.opening) });
        }
      } else if (e.kind === 'floor') {
        const f = floors.find((y) => y.guid === m.guid);
        if (!copy) { shiftDrawnFloor(w, f, m.dx, m.dy); continue; }
        // the copy: the floor drawn again (its openings are not carried: they are the floor's own cut-outs)
        const r = writeDrawnFloor(w, { storey: x0(w, f.storey), points: f.points.map((q) => [q[0] + m.dx, q[1] + m.dy]), kind: f.kind, use: f.use, thickness: f.thickness, offset: f.offset, guid: gid(m.guid) });
        made.set(gid(m.guid), r.id);
      } else if (e.kind === 'column') {
        const c = cols.find((y) => y.guid === m.guid);
        if (!copy) { moveColumn(w, c, m.dx, m.dy); continue; }
        made.set(gid(m.guid), copyColumn(w, c, m.dx, m.dy, gid(m.guid)));
      } else if (copy && e.kind !== 'picture') {
        // 0.12.2 FX.716: stairs, ramps, railings, roof planes, devices, paving and placed library items copy too (model-xform.js)
        const id = copyKindIn(w, e, translation(m.dx, m.dy), gid(m.guid));
        gids.set(m.guid, w.guidOf(id)); made.set(w.guidOf(id), id);
      } else if (copy) {
        fail('model.xform.err.kind', { kind: kindWord(e.kind) });
      } else if (e.kind === 'beam') {   // MW.419: moved without changing shape; the arc (bulge) goes with it
        const x = readBeams(w).find((y) => y.guid === m.guid);
        remakeBeam(w, { ...x, a: [x.a[0] + m.dx, x.a[1] + m.dy], b: [x.b[0] + m.dx, x.b[1] + m.dy] });
      } else if (e.kind === 'stair') {
        moveStairIn(w, m.guid, m.dx, m.dy);
      } else if (SPEC_MOVERS[e.kind]) {
        SPEC_MOVERS[e.kind](w, m.guid, m.dx, m.dy);
      } else if (e.kind === 'item') {
        items.push({ guid: m.guid, dx: m.dx, dy: m.dy });
      }
    }
    if (wallMoves.size) {
      // 0.9 FX.62 (wall tool spec rules 2 and 3): the walls joined to the moved ones follow and stay joined; one undo step
      const plan = holdPlan(w, walls, moveJoined(walls, wallMoves), [...wallMoves.keys()]), ops1 = readOpenings(w, null, walls), touched = [...plan.keys()];   // 0.9 WT.3: the locks hold
      for (const [g, p] of plan) { updateWall(w, g, { a: p.a, b: p.b }, { carryJoined: false }); storeys.add(walls.find((y) => y.guid === g).storey); }
      afterWallMove(w, walls, ops1, touched.filter((g) => !wallMoves.has(g)), false);   // doors of the walls that were carried keep their place; the moved walls take theirs along
    }
    carryStacks(w, walls, copied);
    if (copy) carryObjectUnits(w, [...copied, ...gids]);   // MU.3: a copy keeps the element's own units
    if (items.length) moveItemsIn(w, items);
    if (lines.length) moveLinesIn(w, lines);
    // MW.819: after the plan moves, so a copy (made level with its original) and a moved element are raised from where they now are
    for (const r of raises) raiseIn(w, r.kind, copy ? gids.get(r.guid) : r.guid, r.dz);
    settleFor(w, storeys);
    const ids = list.map((m) => w.byGuid(copy ? (gids.get(m.guid) || m.guid) : m.guid)).filter(Boolean);
    return { id: ids[0] ?? null, ids, made };
  });
}

const x0 = (w, id) => val(w.api.GetLine(w.mid, id, false).GlobalId);
function moveColumn(w, c, dx, dy) {
  const line = w.api.GetLine(w.mid, c.id, false);
  w.movePlacement(line.ObjectPlacement.value, c.at[0] + dx, c.at[1] + dy, 0, c.angle);
}
